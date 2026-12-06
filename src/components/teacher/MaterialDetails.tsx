import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Download, Star } from 'lucide-react';
import type { MaterialGrant, ResourceFile } from '../../types';
import { downloadMaterial, LOCAL_TEACHER, materialFormat, readMaterial, sharedWith, teachingSample } from '../../services/materialLibrary';
import type { LibraryProps } from './ResourcesView';

export function MaterialDetails({item:r, folders, ...props}: LibraryProps & {item:ResourceFile; folders:string[]}) {
  const [tagText,setTagText] = useState((r.tags??[]).join('，'));
  const [kind,setKind] = useState<MaterialGrant['kind']>('class');
  const [target,setTarget] = useState('');
  const [notice,setNotice] = useState('');
  const [url,setUrl] = useState('');
  const viewer = useRef<HTMLDialogElement>(null);
  const sample = r.id===teachingSample;
  const format=materialFormat(r);
  const isPDF=format==='PDF' && !!r.attachmentName;
  const isImage=['PNG','JPEG','JPG','WEBP','GIF'].includes(format);
  const original=!!(r.attachmentName||r.textContent);
  useEffect(()=>{
    if (!r.attachmentName || !(isPDF||isImage)) return;
    let live=true, handle='';
    readMaterial(r).then(b=>{
      if (!live) return;
      handle=URL.createObjectURL(isPDF?b.slice(0,b.size,'application/pdf'):b);
      setUrl(handle);
    }).catch(()=>{if(live)setNotice('原件暂时不可读取。');});
    return ()=>{live=false;if(handle)URL.revokeObjectURL(handle);};
  },[r.id,r.attachmentName,isPDF,isImage]);
  const owned=r.ownerId===LOCAL_TEACHER;
  const peers=new Map(props.state.resources.filter(x=>x.ownerId && x.ownerId!==LOCAL_TEACHER).map(x=>[x.ownerId!,x.uploaderName]));
  const grants=(r.grants??[]).filter(g=>g.target!==LOCAL_TEACHER);
  const choice=kind==='class'?props.shareClasses.map(c=>[c.id,c.name]):[...peers].filter(([id])=>id!==r.ownerId);
  const recipient=choice.some(([id])=>id===target)?target:choice[0]?.[0]??'';
  const given=sharedWith(r,kind,recipient);
  async function download(){try{await downloadMaterial(r);}catch{setNotice('下载失败，请检查原件后重试。');}}
  const preview = (large:boolean) => {
    if (sample && !large) return <img className="lab-preview" src={import.meta.env.BASE_URL+'materials/thevenin-lab.jpg'} alt="教学示例中的示波器、面包板与万用表"/>;
    if (isPDF && url) return <iframe title="PDF 原件" src={url+'#toolbar=0'}/>;
    if (isImage && url) return <img src={url} alt={r.name}/>;
    if (r.textContent) return <pre>{r.textContent}</pre>;
    return <p className="excerpt">{r.summary||'当前文件可下载后打开。'}</p>;
  };
  return <aside className="material-detail">
    <p className="eyebrow">文件预览</p><h2>{r.name}</h2>
    <p className="byline">{format} · {r.sizeLabel} · {r.uploaderName}</p>
    <div className="file-preview">{preview(false)}</div>
    <div className="material-actions file-actions">
      <button className="open-file" onClick={()=>viewer.current?.showModal()}>{original?'打开文件':'打开摘要'} <ArrowUpRight size={13}/></button>
      <button onClick={download}><Download size={14}/>{original?'下载':'下载摘要'}</button>
      {(r.publishedToPlaza||r.bookmarked||owned||sharedWith(r,'teacher',LOCAL_TEACHER)) && <button aria-pressed={!!r.bookmarked} onClick={()=>props.onToggleBookmark(r.id)}><Star size={14} fill={r.bookmarked?'currentColor':'none'}/>{r.bookmarked?'已收藏':'收藏'}</button>}
      <details className="file-more"><summary>更多 <ChevronDown size={12}/></summary><div className="more-panel">
        <label>文件夹<select value={r.folder??''} onChange={e=>props.onUpdate([r.id],{folder:e.target.value})}><option value="">资料库根目录</option>{folders.map(f=><option key={f}>{f}</option>)}</select></label>
        <form onSubmit={e=>{e.preventDefault();props.onUpdate([r.id],{tags:[...new Set(tagText.split(/[,，、]/).map(t=>t.trim()).filter(Boolean))]});setNotice('标签已保存');}}>
          <label>文件标签<input value={tagText} onChange={e=>setTagText(e.target.value)} placeholder="多个标签用逗号分隔"/></label><button>保存标签</button></form>
        {owned && <label><input type="checkbox" checked={r.publishedToPlaza} onChange={e=>props.onTogglePublishPlaza(r.id,e.target.checked)}/>发布到教研广场</label>}
      </div></details>
    </div>
    <section className="property-section"><h3>共享管理</h3><p>{grants.length?'已共享给 '+grants.filter(g=>g.kind==='class').length+' 个班级、'+grants.filter(g=>g.kind==='teacher').length+' 位教师':'尚未对外共享'}</p>
      <details><summary>管理共享 <ChevronDown size={13}/></summary><div className="property-editor">
        <ul>{grants.map(g=><li key={g.kind+g.target}>{g.kind==='class'?props.state.classes.find(c=>c.id===g.target)?.name:peers.get(g.target)} <small>可查看</small>
          {(owned||g.issuer===LOCAL_TEACHER)&&<button onClick={()=>props.onGrant(r.id,g.kind,g.target,false)}>撤销</button>}</li>)}</ul>
        <div className="material-actions"><select aria-label="共享对象类型" value={kind} onChange={e=>{setKind(e.target.value as MaterialGrant['kind']);setTarget('');}}><option value="class">班级</option><option value="teacher">教师</option></select>
        <select aria-label="选择共享对象" value={recipient} onChange={e=>setTarget(e.target.value)}>{choice.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
        <button disabled={!recipient||given} onClick={()=>props.onGrant(r.id,kind,recipient,true)}>{given?'已共享':'确认共享'}</button></div>
      </div></details>
    </section>
    <section className="property-section"><h3>AI 助教</h3><label className="check"><input type="checkbox" checked={r.mountedToAI} onChange={e=>props.onToggleMountAI(r.id,e.target.checked)}/>允许 AI 助教读取此资料</label>
      {r.mountedToAI && <details><summary>使用此材料 <ChevronDown size={13}/></summary><div className="material-actions property-editor">{['生成教案','提炼课件大纲','生成习题','生成实验指导书'].map(task=><button key={task} onClick={()=>props.onUseAI(r.id,task)}>{task}</button>)}</div></details>}
    </section>
    {notice&&<p role="status">{notice}</p>}
    <dialog ref={viewer} className="material-dialog reader"><header><h2>{r.name}</h2><button onClick={()=>viewer.current?.close()}>关闭</button></header>{preview(true)}
      {original && !isPDF && !isImage && !r.textContent && <button onClick={download}>下载原件并使用本机应用打开</button>}
    </dialog>
  </aside>;
}

