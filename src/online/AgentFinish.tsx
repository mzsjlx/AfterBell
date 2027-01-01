import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { RequestFailure, type Controls } from './auth';
import type { components } from './generated/api';
import type { LessonList } from './lesson';
import { stamp } from './MaterialTools';
import { Pending } from './StudyTools';
import { errorText, type Navigate, useAcademic, useMutation } from './study';

type Props={auth:Controls;groupId:string;go:Navigate};
type Receipt=components['schemas']['FinishReceiptDto'];

function VerifyFinish({auth,approvalId,receive}:{
  auth:Controls;approvalId:string;receive:(value:Receipt)=>void;
}) {
  const result=useAcademic<Receipt>(auth,'/agent/finish-receipt',{approvalId});
  useEffect(()=>{if(result.data)receive(result.data);},[result.data,receive]);
  return <div role="status">{result.error?<><p>暂时查不到下课回执，请先核对结果。</p>
    <button type="button" className="mat-link" onClick={result.reload}>查询下课回执</button></>:'正在核对下课回执…'}</div>;
}

function LessonFinish({auth,groupId,go}:Props) {
  const list=useAcademic<LessonList>(auth,'/lessons/list',{groupId,limit:1});
  const [result,set]=useState<Receipt>();
  const [checking,verify]=useState(false);
  const [error,fail]=useState('');
  const {saving,write}=useMutation(auth);
  if (!list.data) return <Pending {...list}/>;
  const lesson=list.data.items[0];
  const done=result?.status==='completed';
  const matches=!result || done || (lesson && result.lessonId===lesson.id &&
    result.targets.length===lesson.groups.length &&
    lesson.groups.every(group=>result.targets.some(t=>t.groupId===group.id)));
  const courseByGroup=new Map(lesson?.groups.map(g=>[g.id,g.name]));
  const courses=[...new Set(courseByGroup.values())];
  const label=(id:string,name:string)=>courses.length>1 && courseByGroup.has(id)
    ? courseByGroup.get(id)+' · '+name : name;
  function reload() {
    set(undefined);fail('');list.reload();
  }
  function receive(r:Receipt) {
    verify(false);
    set(r.status==='invalid'?undefined:r);
    fail(r.status==='invalid'?'课堂或预览已变化，请重新核对。':
      checking && r.status==='pending'?'尚未下课，请核对后再确认。':'');
  }
  function request() {
    if (!lesson || saving || done || checking || !matches) return;
    fail('');
    const input={groupId,lessonId:lesson.id,...(result && {approvalId:result.approvalId,confirmed:true})};
    void write<Receipt>(result?'/agent/finish-confirm':'/agent/finish-preview',input,receive,e=>{
      if (result && (!(e instanceof RequestFailure) || !e.status || e.status===408 || e.status>=500)) {
        verify(true);
        return;
      }
      set(undefined);
      fail(errorText(e));
    });
  }
  return <section className="mat-panel ag-stack agent-finish" data-paper-leave={checking || saving ? '正在核对下课结果，离开后请先查看课堂状态。确认离开？':undefined}>
    <div className="ag-line">
      <strong>{courses.join('、') || '结束课堂'}</strong>
      {!checking && !done && <button type="button" className="mat-link" disabled={saving} onClick={reload}>
        <RefreshCw size={15}/>刷新课堂</button>}
    </div>
    {!lesson?<p className="edu-quiet">本班暂无由你开启的课堂。</p>:<>
      <small>开课人 · 本人　{stamp(result?.startedAt || lesson.startedAt)} 开课</small>
      {!result?<p>{lesson.groups.map(g=>label(g.id,g.groupName)).join('、')} · {lesson.total} 人</p>:<>
        <div className="ag-list">{result.targets.map(t=>
          <div key={t.groupId} className="ag-line">
            <span>{label(t.groupId,t.name)}</span>
            <strong>{t.count} 人</strong>
          </div>)}</div>
        <strong>共 {result.total} 人 · 已签到 {result.present} 人</strong>
        <small>课堂版本 {result.version} · {done?'已完成':'预览有效至 '+stamp(result.expiresAt)}</small>
      </>}
      {checking && result?<VerifyFinish auth={auth} approvalId={result.approvalId} receive={receive}/>:
        done?<strong role="status">课堂已结束</strong>:<>
          {result && <p className="af-warning">以上班级将同时下课，签到和进行中的互动也会结束。</p>}
          {error && <p role="alert" className="mat-error">{error}</p>}
          {!matches && <p role="alert" className="mat-error">课堂与预览范围不符，请刷新课堂。</p>}
          <button type="button" className="mat-primary" disabled={saving || !matches} onClick={request}>
            {saving?'核对中…':result?'确认下课':'预览下课'}</button>
        </>}
      {!checking && <button type="button" className="mat-link" disabled={saving}
        onClick={()=>go({page:'lesson',lessonId:lesson.id})}>{done?'查看课堂记录':'回到课堂'}</button>}
    </>}
  </section>;
}

export function AgentFinish(props:Props) {
  return <LessonFinish key={props.groupId} {...props}/>;
}
