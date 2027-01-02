import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Maximize, Minimize, X } from 'lucide-react';
import { triggerDownload } from './MaterialEditor';
import './lesson-presentation.css';

type Props = {blob:Blob;name:string;close:()=>void};
type Slide = {lines:string[];images:string[]};
type Preview = {kind:'slides';slides:Slide[]} | {kind:'text';text:string}
  | {kind:'image'|'pdf';url:string} | {kind:'unavailable'};
const MiB=1024*1024;
const elements=(root:Document|Element,name:string)=>Array.from(root.getElementsByTagNameNS('*',name));
const relId=(element:Element,name:string)=>Array.from(element.attributes)
  .find(a=>a.localName===name && a.namespaceURI?.endsWith('/relationships'))?.value;

// Read only the presentation's internal slide and bitmap relationships.
// Never insert source markup, open speaker notes, or follow external targets.
async function presentation(blob:Blob,url:(data:Blob)=>string,signal:AbortSignal):Promise<Slide[]> {
  const {unzipSync}=await import('fflate');
  const data=new Uint8Array(await blob.arrayBuffer());
  signal.throwIfAborted();
  let entries=0,xmlBytes=0,imageBytes=0;
  const seen=new Set<string>();
  const files=unzipSync(data,{filter:({name,size,originalSize})=>{
    if (++entries>4096) throw Error();
    const xml=/^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(?:_rels\/slide\d+\.xml\.rels|slide\d+\.xml))$/.test(name);
    const image=/^ppt\/media\/[\w-]+\.(?:png|jpe?g)$/i.test(name);
    if (!xml && !image) return false;
    if (seen.has(name)) throw Error();
    seen.add(name);
    const bytes=Math.max(size,originalSize);
    if (image) return bytes<=6*MiB && (imageBytes+=bytes)<=12*MiB;
    if (bytes>2*MiB || (xmlBytes+=bytes)>12*MiB) throw Error();
    return true;
  }});
  const parser=new DOMParser(),decoder=new TextDecoder('utf-8',{fatal:true});
  function read(path:string) {
    if (!files[path]) throw Error();
    const source=decoder.decode(files[path]);
    if (/<!DOCTYPE|<\?xml-stylesheet/i.test(source)) throw Error();
    const doc=parser.parseFromString(source,'application/xml');
    if (elements(doc,'parsererror').length) throw Error();
    return doc;
  }
  function relations(path:string,kind:'slide'|'image') {
    const result=new Map<string,string>();
    if (!files[path]) return result;
    for (const rel of elements(read(path),'Relationship')) {
      const id=rel.getAttribute('Id'),target=rel.getAttribute('Target');
      if (!id || !target || !rel.getAttribute('Type')?.endsWith('/'+kind) ||
          rel.getAttribute('TargetMode')==='External') continue;
      const key=target.startsWith('/') ? target.slice(1) : 'ppt/'+target.replace(/^\.\.\//,'');
      if (files[key] && key.startsWith(kind==='image'?'ppt/media/':'ppt/slides/slide')) result.set(id,key);
    }
    return result;
  }
  const targets=relations('ppt/_rels/presentation.xml.rels','slide');
  const order=elements(read('ppt/presentation.xml'),'sldId');
  const paths=new Set<string>();
  const bitmaps=new Map<string,string>();
  const slides:Slide[]=[];
  for (const slide of order) {
    const path=targets.get(relId(slide,'id') || '');
    if (!path || paths.has(path) || paths.size>=128) throw Error();
    paths.add(path);
    if (paths.size%8===0) {
      await new Promise(resolve=>window.setTimeout(resolve,0));
      signal.throwIfAborted();
    }
    const xml=read(path);
    if (['0','false','off'].includes(xml.documentElement.getAttribute('show') || '')) continue;
    const lines=elements(xml,'p').map(p=>elements(p,'t').map(t=>t.textContent).join('').trim()).filter(Boolean);
    const media=relations(path.replace('slides/','slides/_rels/')+'.rels','image');
    const images=new Set<string>();
    for (const blip of elements(xml,'blip')) {
      const file=media.get(relId(blip,'embed') || '');
      if (!file) continue;
      if (!bitmaps.has(file)) {
        const type=/\.png$/i.test(file)?'image/png':'image/jpeg';
        bitmaps.set(file,url(new Blob([new Uint8Array(files[file])],{type})));
      }
      images.add(bitmaps.get(file)!);
      if (images.size>=8) break;
    }
    slides.push({lines,images:Array.from(images)});
  }
  if (!slides.length) throw Error();
  return slides;
}

async function preview(blob:Blob,name:string,url:(data:Blob)=>string,signal:AbortSignal):Promise<Preview> {
  if (!blob.size || blob.size>12*MiB) return {kind:'unavailable'};
  if (/\.pptx$/i.test(name)) return {kind:'slides',slides:await presentation(blob,url,signal)};
  if (/\.(txt|md)$/i.test(name) && blob.size<=240000) return {kind:'text',text:await blob.text()};
  if (/\.(jpe?g|png)$/i.test(name)) return {kind:'image',
    url:url(blob.slice(0,blob.size,/\.png$/i.test(name)?'image/png':'image/jpeg'))};
  if (/\.pdf$/i.test(name) && navigator.pdfViewerEnabled !== false)
    return {kind:'pdf',url:url(blob.slice(0,blob.size,'application/pdf'))};
  return {kind:'unavailable'};
}

export function LessonPresentation({blob,name,close}:Props) {
  const modal=useRef<HTMLDialogElement>(null),stage=useRef<HTMLDivElement>(null);
  const touch=useRef<Pick<Touch,'clientX'|'clientY'>|null>(null);
  const [view,setView]=useState<Preview>(),[index,page]=useState(0),[full,expand]=useState(false);
  const slides=view?.kind==='slides'?view.slides:[],current=slides[index];
  useEffect(()=>{
    const dialog=modal.current!;
    dialog.showModal();
    const changed=()=>expand(document.fullscreenElement===stage.current);
    document.addEventListener('fullscreenchange',changed);
    return ()=>{
      document.removeEventListener('fullscreenchange',changed);
      dialog.close();
    };
  },[]);
  useEffect(()=>{
    const urls:string[]=[],controller=new AbortController();
    const url=(data:Blob)=>{
      controller.signal.throwIfAborted();
      const path=URL.createObjectURL(data);
      urls.push(path);
      return path;
    };
    page(0);
    setView(undefined);
    preview(blob,name,url,controller.signal).then(result=>{
      if (!controller.signal.aborted) setView(result);
    }).catch(()=>{if (!controller.signal.aborted) setView({kind:'unavailable'});});
    return ()=>{
      controller.abort();
      urls.forEach(link=>URL.revokeObjectURL(link));
    };
  },[blob,name]);
  function turn(step:number) {
    if (slides.length) page(i=>Math.max(0,Math.min(slides.length-1,i+step)));
  }
  async function toggle() {
    if (full) {
      if (document.fullscreenElement===stage.current) await document.exitFullscreen().catch(()=>{});
      expand(false);
    } else {
      // Android WebView and some mobile browsers only support CSS full bleed.
      expand(true);
      try {await stage.current?.requestFullscreen?.();} catch { /* Keep the expanded layout. */ }
    }
  }
  return <dialog className="lesson-presentation" ref={modal} aria-label="课件演示"
    onCancel={event=>{event.preventDefault();close();}}
    onKeyDown={event=>{
      if (event.key==='ArrowLeft') turn(-1);
      if (event.key==='ArrowRight') turn(1);
    }}>
    <div className="lp-stage" ref={stage} data-full={full}>
      <header>
        <button type="button" aria-label="关闭演示" onClick={close}><X/></button>
        <strong>{name}</strong>
        <button type="button" aria-label="另存原件" onClick={()=>triggerDownload(blob,name)}><Download/></button>
        <button type="button" aria-label={full?'退出全屏':'全屏演示'} onClick={toggle}>{full?<Minimize/>:<Maximize/>}</button>
      </header>
      <div className="lp-content" key={index} tabIndex={0}
        onTouchStart={e=>{touch.current=e.touches.length===1?e.touches[0]:null;}}
        onTouchEnd={e=>{
          const origin=touch.current;
          touch.current=null;
          if (!origin || e.touches.length || !current || window.getSelection()?.toString()) return;
          const dx=e.changedTouches[0].clientX-origin.clientX,dy=e.changedTouches[0].clientY-origin.clientY;
          if (Math.abs(dx)>Math.max(56,Math.abs(dy)*2)) turn(dx<0?1:-1);
        }}>
        {!view && <p role="status">正在打开…</p>}
        {view?.kind==='unavailable' && <p role="status">暂时无法预览，请另存原件后在本机打开。</p>}
        {view?.kind==='image' && <img src={view.url} alt={name} onError={()=>setView({kind:'unavailable'})}/>}
        {view?.kind==='pdf' && <object type="application/pdf" data={view.url} aria-label={name}>
          请另存原件后在本机打开 PDF。
        </object>}
        {view?.kind==='text' && <article>{view.text}</article>}
        {current && <article className="lp-slide">
          {current.lines.length>0 && <h2>{current.lines[0]}</h2>}
          {current.lines.slice(1).map((line,i)=><p key={i}>{line}</p>)}
          {current.images.map((src,i)=><img src={src} key={src} alt={'插图 '+(i+1)}/>)}
          {!current.lines.length && !current.images.length && <p>本页需用原件查看</p>}
        </article>}
      </div>
      {current && <footer>
        <button type="button" aria-label="上一页" disabled={!index} onClick={()=>turn(-1)}><ChevronLeft/></button>
        <span aria-live="polite">图文预览　{index+1} / {slides.length}</span>
        <button type="button" aria-label="下一页" disabled={index===slides.length-1} onClick={()=>turn(1)}><ChevronRight/></button>
      </footer>}
    </div>
  </dialog>;
}
