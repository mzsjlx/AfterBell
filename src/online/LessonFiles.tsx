import { lazy, Suspense, useState } from 'react';
import { FileText } from 'lucide-react';
import { fileSize, refFor } from './MaterialTools';
import { useAgentRequest, type Context, type Run } from './agent-request';
import { PaperSheet } from './MobilePaperUI';
import { Pending } from './StudyTools';
import type { Controls } from './auth';
import type { Lesson } from './lesson';
import type { MaterialItem, MaterialList } from './material-api';
import { errorText, useAcademic, useMutation, type Navigate } from './study';
import './mobile-classroom.css';

const Presentation=lazy(()=>import('./LessonPresentation').then(m=>({default:m.LessonPresentation})));
type Props={lesson:Lesson;auth:Controls;go:Navigate};
function Audience({lesson,id,select,disabled}:{lesson:Lesson;id:string;select:(s:string)=>void;disabled:boolean}) {
  return lesson.groups.length>1 ? <label className="launch-type">授课班级
    <select aria-label="授课班级" disabled={disabled} value={id} onChange={e=>select(e.target.value)}>
      {lesson.groups.map(g=><option key={g.id} value={g.id}>{g.groupName}</option>)}
    </select>
  </label> : null;
}

export function LessonFiles({auth,lesson,go,teacher,offline=false}:Props & {teacher:boolean;offline?:boolean}) {
  const [id,select]=useState(lesson.groups[0].id);
  const [preview,show]=useState<{blob:Blob;name:string}>();
  const [error,report]=useState('');
  const [offset,page]=useState(0);
  const {write,saving}=useMutation(auth);
  const scope={library:'course' as const,groupId:id,lessonId:lesson.id};
  const result=useAcademic<MaterialList>(auth,'/materials/list',{...scope,offset,limit:20},!offline);
  const files=result.data;
  function present(item:MaterialItem) {
    report('');
    void write<Blob>('/materials/download',refFor(item),blob=>show({blob,name:item.filename}),e=>report(errorText(e)));
  }
  if(offline) return <p>请在联网后查看资料</p>;
  return <section className="lesson-library">
    <Audience lesson={lesson} id={id} disabled={saving} select={v=>{select(v);page(0);report('');}}/>
    {!files?<Pending {...result}/>:<>
      {teacher && files.canUpload && <button type="button" className="lesson-upload" disabled={saving}
        onClick={()=>go({page:'upload',...scope,category:'课堂课件'})}>上传课件</button>}
      {!files.total && <p className="lesson-quiet">这节课还没有资料</p>}
      {files.items.map(item=><div key={item.id} className="lesson-document">
        <button type="button" disabled={saving} onClick={()=>go({page:'material',materialId:item.id,groupId:id})}>
          <FileText size={20}/><span><b>{item.title}</b><small>{item.format.toUpperCase()}　{fileSize(item.byteSize)}</small></span>
        </button>
        {teacher && item.download && <button type="button" className="lesson-show" disabled={saving}
          onClick={()=>present(item)}>演示</button>}
      </div>)}
      {files.total>20 && <div className="lesson-small-links">
        {offset>0 && <button type="button" onClick={()=>page(offset-20)}>上一批</button>}
        {offset+20<files.total && <button type="button" onClick={()=>page(offset+20)}>下一批</button>}
      </div>}
      {error && <p role="alert">{error}</p>}
      {preview && <Suspense fallback={<p role="status">正在打开课件…</p>}>
        <Presentation {...preview} close={()=>show(undefined)}/>
      </Suspense>}
    </>}
  </section>;
}

export function LessonEnd({lesson,auth,go,close}:Props & {close:()=>void}) {
  const [id,select]=useState(lesson.groups[0].id);
  const scope={groupId:id,lessonId:lesson.id};
  const result=useAcademic<MaterialList>(auth,'/materials/list',{...scope,library:'course',limit:50});
  const files=result.data;
  const context=useAcademic<Context>(auth,'/agent/context',{});
  const agent=context.data;
  const allowed=agent?.groups.find(g=>g.id===id)?.canPublish;
  const [error,report]=useState('');
  const [draft,save]=useState<Run>();
  const {busy,start,cancel}=useAgentRequest(auth,report,context.reload);
  const prompt='请根据本节课件、快问和课堂互动，拟两道课后巩固题。';
  const {rounds,questions,feedback}=lesson.activity;
  const quizzes=rounds.filter(r=>r.kind==='quiz');
  const raised=rounds.filter(r=>r.kind==='hand').reduce((n,r)=>n+r.count,0);
  const pace=feedback.reduce((n,r)=>n+r.slow+r.good+r.fast,0);
  const shared=files?.items.filter(i=>i.quiz && i.retrieve)??[];
  const disabled=!allowed?'当前班级未开放命题权限':
    agent?.mode==='off' || !agent?.tools.some(t=>t.name==='quiz')?'本空间未启用小铃出题':
    !agent.remaining?'今天的生成次数已用完':'';
  const create=()=>{
    if(busy || disabled) return;
    if(agent?.mode==='model' && !window.confirm('将把授权课件片段、教师题面和互动统计交给模型服务，生成一份待审核草稿。继续吗？'))return;
    void start({kind:'quiz',...scope,prompt},item=>{
      if(item.state==='completed' && item.paperId)save(item);
      else report(item.state==='cancelled'?'已取消':'未能生成草稿，请重试');
    });
  };
  return <PaperSheet title="小铃课后出题" kind="lesson-end" dismiss={close} disabled={busy}>
    <div className="lesson-summary"><i className="pet" aria-hidden="true"/><div>
      <strong>{lesson.groups[0].name}</strong>
      <small>{lesson.groups.length===1?lesson.groups[0].groupName:'合班授课'}</small>
    </div></div>
    <Audience lesson={lesson} id={id} select={value=>{select(value);report('');}} disabled={busy || !!draft}/>
    {draft ? <>
      <div className="lesson-draft" role="status">
        <strong>已生成草稿</strong><span>未发放</span>
        <p>{draft.label}</p>
      </div>
      <button type="button" className="lesson-primary" onClick={()=>{
        close();go({page:'compose',paperId:draft.paperId,groupId:id,agentTab:'draft'});
      }}>审阅并改题</button>
    </>:!files?<Pending {...result}/>:<>
      <dl className="lesson-sources">
        <div><dt>授权课件</dt><dd>{shared.length?shared.map(f=>f.title).join('、'):'暂无'}</dd></div>
        <div><dt>随堂快问</dt><dd>{quizzes.length} 题</dd></div>
        <div><dt>课堂互动</dt><dd>抢答 {raised}　反馈 {pace}　提问 {questions.length}</dd></div>
      </dl>
      {!!files.total && !shared.length && <p className="lesson-quiet">使用课件需同时开启「小铃检索」与「出题」。</p>}
      {error && <p role="alert">{error}</p>}
      {busy ? <button className="lesson-primary" type="button" onClick={cancel}>取消生成</button>
        : !agent ? <Pending {...context}/> : disabled ? <p className="lesson-quiet">{disabled}</p> : <>
          <p className="lesson-quiet">{agent.mode==='template'?'本地模板':'模型辅助'}，只生成草稿</p>
          <button type="button" className="lesson-primary" onClick={create}>让小铃拟题</button>
        </>}
    </>}
    {!busy && <div className="lesson-small-links">
      {!draft && allowed && <button type="button" onClick={()=>{close();go({page:'agent',kind:'quiz',...scope,q:prompt});}}>自定义要求</button>}
      <button type="button" onClick={close}>先看复盘</button>
    </div>}
  </PaperSheet>;
}
