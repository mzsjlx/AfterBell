import { useEffect, useRef, useState } from 'react';
import { AudioLines, Image, Pause, Play, X } from 'lucide-react';
import { requestKey, type Controls } from './auth';
import { box, forbidden, type Detail } from './message-data';
import { errorText } from './study';

type Item=Detail['items'][number];
type Media={mediaType:string;media:string};
const maxSize=512*1024;
const stop=(stream:MediaStream)=>stream.getTracks().forEach(track=>track.stop());

function useObjectUrl(blob?:Blob) {
  const [url,set]=useState('');
  useEffect(()=>{
    if (!blob) {set('');return;}
    const url=URL.createObjectURL(blob);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  return blob ? url : '';
}

function VoiceClip({src,failed}:{src:string;failed:()=>void}) {
  const clip=useRef<HTMLAudioElement>(null);
  const [playing,play]=useState(false);
  const [length,duration]=useState(0);
  const [time,progress]=useState(0);
  return <button className="chat-clip" aria-label={playing?'暂停语音':'播放语音'} onClick={()=>{
    const player=clip.current!;
    if (player.paused) {
      document.querySelectorAll<HTMLAudioElement>('.chat-clip audio').forEach(el=>{if(el!==player)el.pause();});
      void player.play().catch(e=>{if(e.name!=='AbortError')failed();});
    } else player.pause();
  }}>
    <audio ref={clip} src={src} preload="metadata" aria-label="语音消息" onError={failed}
      onPlay={()=>play(true)} onPause={()=>play(false)} onEnded={()=>progress(0)}
      onTimeUpdate={e=>progress(e.currentTarget.currentTime)}
      onDurationChange={e=>{if(Number.isFinite(e.currentTarget.duration))duration(e.currentTarget.duration);}}/>
    {playing?<Pause size={16}/>:<Play size={16}/>}
    <span className="chat-wave" aria-hidden>{[6,12,9,17,20,10,14,7,15,19,10,6].map((height,i)=>
      <i key={i} style={{height,opacity:playing && i/12>time/length ? .32 : 1}}/>)}</span>
    {length ? Math.ceil(length)+'″' : '语音'}
  </button>;
}

// Stay out of message history, search and repeated polling responses. Load only
// visible media, with the same identity and current room as the text transcript.
export function ChatMedia({auth,room,item}:{auth:Controls;room:string;item:Item}) {
  const node=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [file,set]=useState<Blob>();
  const [failed,fail]=useState(false);
  const [version,retry]=useState(0);
  const url=useObjectUrl(file);
  const photo=item.mediaType==='image/jpeg';
  useEffect(()=>{
    const controller=new AbortController();
    const watch=new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting)) return;
      watch.disconnect();
      void auth.academic<Media>(box('media'),{room,id:item.id},controller.signal).then(data=>{
        if (controller.signal.aborted) return;
        if (data.mediaType!==item.mediaType) throw Error();
        const bytes=Uint8Array.from(atob(data.media),v=>v.charCodeAt(0));
        set(new Blob([bytes],{type:data.mediaType}));
      }).catch(()=>{if(!controller.signal.aborted)fail(true);});
    });
    watch.observe(node.current!);
    return ()=>{watch.disconnect();controller.abort();};
  },[auth,room,item.id,item.mediaType,version]);
  return <div ref={node} className="chat-attachment" data-image={photo}>
    {failed ? <button onClick={()=>{set(undefined);fail(false);retry(n=>n+1);}}>重新加载{photo?'图片':'语音'}</button> :
      !url ? <span role="status">{photo?<Image size={20}/>:<AudioLines size={20}/>}加载中</span> :
      photo ? <>
        <button onClick={()=>dialog.current?.showModal()} aria-label="查看图片">
          <img src={url} alt="聊天图片" onError={()=>fail(true)}/>
        </button>
        <dialog ref={dialog} aria-label="图片预览" onClick={()=>dialog.current?.close()}>
          <img src={url} alt="聊天大图"/><button aria-label="关闭图片"><X/></button>
        </dialog>
      </> : <VoiceClip src={url} failed={()=>fail(true)}/>}
  </div>;
}

// Canvas conversion drops photo metadata. Do not upload the original camera file.
export async function photoPreview(file:File) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size>20*1024*1024)
    throw Error('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片');
  const img=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d')!;
    let scale=Math.min(1,1600/Math.max(img.width,img.height));
    for (const quality of [.88,.8,.72,.64]) {
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const result=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
      if (result && result.size<=maxSize) return result;
      scale*=.8;
    }
    throw Error('图片过大，请裁剪后再试');
  } finally {img.close();}
}

export function VoiceButton({ready}:{ready:(recording:Blob)=>void}) {
  const active=useRef<MediaRecorder|null>(null);
  const pending=useRef(false);
  const [state,change]=useState<'idle'|'wait'|'recording'|'ending'>('idle');
  const [hint,report]=useState('');
  const [seconds,tick]=useState(0);
  useEffect(()=>{
    function cancel(){
      pending.current=false;
      const rec=active.current;
      active.current=null;
      if (rec) {
        if (rec.state!=='inactive') rec.stop();
        stop(rec.stream);
      }
    }
    function leave(){
      if (document.hidden) { cancel();change('idle'); }
    }
    document.addEventListener('visibilitychange',leave);
    return ()=>{document.removeEventListener('visibilitychange',leave);cancel();};
  },[]);
  useEffect(()=>{
    if (state!=='recording') return;
    const timer=window.setInterval(()=>tick(s=>s+1),1000);
    const end=window.setTimeout(()=>active.current?.stop(),60000);
    return ()=>{clearInterval(timer);clearTimeout(end);};
  },[state]);
  async function start() {
    if (active.current || pending.current) return;
    report('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==='undefined') {
      report('这里无法录音，请在支持麦克风的安全连接中使用。');
      return;
    }
    const mimeType=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
    if (!mimeType) { report('当前浏览器不支持录音');return; }
    pending.current=true;
    change('wait');
    let stream:MediaStream|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if (!pending.current) return stop(stream);
      const recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:32000});
      const chunks:Blob[]=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{
        stop(recorder.stream);
        if (active.current!==recorder) return;
        active.current=null;
        change('idle');
        const blob=new Blob(chunks,{type:mimeType.split(';')[0]});
        if (blob.size<160 || blob.size>maxSize) report('录音为空或过长，请重新录制。');
        else ready(blob);
      };
      recorder.onerror=()=>{
        stop(recorder.stream);
        if(active.current===recorder){active.current=null;change('idle');report('录音中断，请重试。');}
      };
      recorder.start();
      active.current=recorder;
      change('recording');tick(0);
    } catch {
      if(stream) stop(stream);
      if(pending.current){change('idle');report('无法录音，请检查麦克风权限。');}
    } finally { pending.current=false; }
  }
  return <div className="chat-voice">
    <button type="button" disabled={state==='wait'||state==='ending'} onClick={()=>{
      if(state==='recording'){change('ending');active.current?.stop();}
      else void start();
    }}>{state==='recording'?'结束录音 '+seconds+'″':state==='idle'?'点击录音':'请稍候'}</button>
    {hint && <small role="alert">{hint}</small>}
  </div>;
}

export function MediaPreview({file,room,auth,close,done,deny}:{
  file:Blob;room:string;auth:Controls;close:()=>void;done:()=>void;deny:()=>void;
}) {
  const [error,fail]=useState('');
  const [saving,save]=useState(false);
  const [key]=useState(requestKey);
  const url=useObjectUrl(file);
  const current=useRef<AbortController|null>(null);
  useEffect(()=>()=>current.current?.abort(),[]);
  async function send() {
    if(current.current) return;
    const controller=new AbortController();
    current.current=controller;
    save(true);fail('');
    try {
      const bytes=new Uint8Array(await file.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      await auth.academic(box('send'),{room,mediaType:file.type,media:btoa(binary)},controller.signal,key);
      if (!controller.signal.aborted) done();
    } catch(e) {
      if(!controller.signal.aborted) {
        if (forbidden(e)) deny(); else fail(errorText(e));
      }
    } finally {current.current=null;if(!controller.signal.aborted)save(false);}
  }
  const image=file.type==='image/jpeg';
  return <div className="chat-preview">
    {url && (image?<img alt="待发送图片" src={url}/>:<audio controls src={url} aria-label="试听录音"/>)}
    {error && <p role="alert">{error}</p>}
    <div><button disabled={saving} onClick={close}>取消</button>
      <button className="lt-send" disabled={saving} onClick={send}>{saving?'发送中':error?'重试发送':image?'发送图片':'发送语音'}</button>
    </div>
  </div>;
}
