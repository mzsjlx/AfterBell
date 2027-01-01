import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, MessageCircle, Palette, RefreshCw, Send } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import type { Controls } from './auth';
import { Editor, Rules, ScoreHistory, Sources, Topics } from './LedgerDetail';
import type { LedgerDto, LedgerGroupDto, LedgerRowDto } from './ledger-api';
import { deltaText, names, parts, project, ruleName, states, visibleToStudent, weightedPart } from './ledger-utils';
import type { Navigate, Route } from './study';
import './desktop-grade-detail.css';

type Props = {
  commit:()=>void;
  auth:Controls; route:Route; go:Navigate; back:()=>void; onAppearance:()=>void;
  book:LedgerDto; group:LedgerGroupDto; row?:LedgerRowDto; reload:()=>void; preferences:ReactNode;
};
type Individual=Props & {row:LedgerRowDto};
const score=(n:number|null)=>n===null?'—':String(Math.round(n*100)/100);
const heading=(iso:string)=>new Date(Date.parse(iso)+8*3600000).toISOString().slice(5,16).replace('-','.').replace('T','　');

function Neighbours({route,book,group,row,go,auth}:Individual) {
  const [range,show]=useState<{index:number;total:number;prev?:string;next?:string}>();
  // Walk only as far as the requested student. Never join pages from different roster versions.
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const read=async()=>{
      const limit=100;
      let above:string|undefined;
      let match:number|undefined;
      for(let offset=0;!signal.aborted;offset+=limit){
        const page=await auth.academic<LedgerDto>('/grades/ledger',{groupId:group.id,metrics:true,
          q:route.q,status:route.kind,classId:route.classId,band:route.band,gradeOrder:route.gradeOrder??'number',offset,limit},signal);
        if(signal.aborted || page.groupId!==group.id || page.token!==book.token)return;
        if(match!==undefined){
          show({index:match,total:page.total,prev:above,next:page.rows[0]?.memberId});return;
        }
        const at=page.rows.findIndex(person=>person.memberId===row.memberId);
        if(at>=0){
          above=at?page.rows[at-1].memberId:above;
          match=offset+at;
          if(at+1<page.rows.length || match+1===page.total){
            show({index:match,total:page.total,prev:above,next:page.rows[at+1]?.memberId});return;
          }
        }else above=page.rows.at(-1)?.memberId;
        if(!page.rows.length || offset+page.rows.length>=page.total)return;
      }
    };
    void read().catch(()=>{if(!signal.aborted)show(undefined);});
    return ()=>controller.abort();
  },[book.token,group.id,row.memberId,route,auth.academic]);
  const step=(memberId?:string)=>{if(memberId)go({...route,memberId},true);};
  return range?<div className="pgd-neighbours">
    <button aria-label="上一位学生" disabled={!range.prev} onClick={()=>step(range.prev)}><ChevronLeft/></button>
    <span>{range.index+1} / {range.total}</span>
    <button aria-label="下一位学生" disabled={!range.next} onClick={()=>step(range.next)}><ChevronRight/></button>
  </div>:null;
}

function Head(p:Props & {child?:string;close?:()=>void}) {
  const {onAppearance,reload,group,back,row,child,close}=p;
  return <header className="pgd-head">
    <button aria-label="返回" onClick={close ?? back}><ArrowLeft/>平时分台账</button>
    <span>/</span><b title={group.course}>{group.name}</b><span>/</span>
    <strong>{child ?? (row?'个人平时分':'评分权重与助教规则')}</strong>
    <div className="pgd-tools">
      <button aria-label="刷新成绩" title="刷新成绩" onClick={reload}><RefreshCw/></button>
      <button aria-label="切换外观" title="切换外观" onClick={onAppearance}><Palette/></button>
      {row && !child && <Neighbours {...p} row={row}/>}
    </div>
  </header>;
}

function RulePage(p:Props) {
  const {group,auth,book,back,preferences}=p;
  return <div className="edu-body lg-body pgr">
    <Head {...p}/>
    <div className="pgr-layout">
      <section className="pgr-rail">
        <h2>{group.course}</h2><p>{group.term} · {group.name}</p>
        <b>评分权重与助教规则</b>
        <small>{ruleName(book.rule.revision)}　·　{book.canEdit?'可编辑':'只读'}</small>
        <button onClick={back}><ChevronLeft/>返回台账</button>
      </section>
      <section className="pgr-main">
        <Rules auth={auth} book={book} reload={p.commit} desktop preferences={preferences}/>
      </section>
    </div>
  </div>;
}

function Composition({row,go,group}:Individual) {
  const {scores,values,rule}=row;
  const base=project({...scores,classroom:values.classroom},rule.weights).total;
  const delta=base===null || scores.total===null?null:Math.round((scores.total-base)*100)/100;
  return <section className="pgd-sheet">
    <div className="pgd-label">
      <h2>成绩构成</h2>
      <button onClick={()=>go({page:'ledger',groupId:group.id,ledgerTab:'rules'})}>计分规则<ChevronRight/></button>
    </div>
    <table>
      <thead><tr><th>项目</th><th>原始分</th><th>权重</th><th>折算分</th></tr></thead>
      <tbody>{parts.map(key=>{
        const n=key==='classroom'?values.classroom:scores[key];
        return <tr key={key} data-part={key}>
          <th><i/>{names[key]}</th>
          <td>{score(n)}</td><td>{rule.weights[key]}%</td>
          <td>{n===null?'—':weightedPart(n,rule.weights[key]).toFixed(2).replace(/(\.\d)0$/,'$1')}</td>
        </tr>;
      })}</tbody>
      <tfoot>
        <tr><th colSpan={3}>加权成绩</th><td>{score(base)}</td></tr>
        <tr><th colSpan={2}>互动加分 <em>{deltaText(row.bonus)}</em></th>
          <td colSpan={2}>折算 {delta===null?'—':deltaText(delta)}</td></tr>
      </tfoot>
    </table>
    <small>{ruleName(row.rule.revision)}　·　课堂计分 {score(scores.classroom)}</small>
  </section>;
}

function Recent({row,group,go,all}:Individual & {all:()=>void}) {
  const groupId=group.id;
  const latest=row.current ?? row;
  const records=[
    ...latest.bonuses.map(item=>({time:item.createdAt,label:item.delta<0?'撤销加分':'课堂互动',value:deltaText(item.delta),
      hint:item.title,open:()=>go({page:'history',lessonId:item.lessonId,groupId})})),
    ...latest.tasks.filter(item=>item.submittedAt).map(item=>({time:item.submittedAt!,label:item.title,
      value:item.score===null?'待核':score(item.score)+' 分',hint:'第 '+item.attempt+' 次提交'+(item.late?' · 补交':''),
      open:()=>go({page:'reviews',recipientId:item.recipientId,groupId})})),
  ].sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  return <section className="pgd-recent">
    <div className="pgd-label"><h2>近期表现</h2><button onClick={all}>全部记录<ChevronRight/></button></div>
    {!records.length && <p>暂无作业或课堂加分记录</p>}
    {records.slice(0,3).map((x,i)=><button key={i} className="pgd-event" onClick={x.open}>
      <small>{heading(x.time)}</small>
      <strong>{x.label}　<em>{x.value}</em></strong><span>{x.hint}<ChevronRight/></span>
    </button>)}
  </section>;
}

function IndividualPage(p:Individual) {
  const {row,go,book,group,back,auth}=p;
  const [pane,open]=useState<'edit'|'records'>();
  const correcting=visibleToStudent(row);
  const editLabel=correcting?'更正成绩':'录入成绩';
  const close=()=>{
    if(document.querySelector('.pgd-editor [data-paper-leave]') && !window.confirm('成绩更改尚未保存，确定离开？'))return;
    open(undefined);
  };
  const groupId=group.id;
  const chat=(followUp?:string)=>go({page:'messages',groupId,memberId:row.memberId,followUp});
  const focus=row.topics.find(x=>x.errors)?.name || group.course;
  const latestTasks=row.current?.tasks ?? row.tasks;
  const tasks=latestTasks.length;
  return <div className="edu-body lg-body pgd" data-member={row.memberId}>
    <Head {...p} child={pane==='edit'?editLabel:pane?'全部记录':undefined} close={pane?close:undefined}/>
    <div className="pgd-hero">
      <div><h1>{row.name} <small>{row.number}</small></h1>
        <div className="pgd-sub">{group.course}　·　出勤 {row.meetings?row.attended+'/'+row.meetings:'—'}
         　·　任务完成 {tasks?Math.round(latestTasks.filter(t=>t.submittedAt).length/tasks*100)+'%':'—'}</div>
      </div>
      <div className="pgd-total"><div>综合平时分<small>{states[row.status]}</small></div>
        <strong>{score(row.scores.total)}</strong></div>
    </div>
    {row.stale && <p className="pgd-warning" role="status">{correcting?'已发布成绩保留原值，更正前请核对最新来源。':'计分来源已更新，请重新核对成绩。'}</p>}
    {pane==='edit'?<div className="pgd-editor">
      <Editor auth={auth} book={book} row={row} reload={p.commit}/>
      <Sources source={row.current ?? row} label={row.current?'最新计分来源':'计分明细'}/>
    </div>:pane==='records'?<div className="pgd-records">
      <div><Sources source={row} label={correcting?'已发布成绩明细':'计分明细'}/>
        {row.current && row.stale && <Sources source={row.current} label="最新计分来源"/>}
        <ScoreHistory row={row}/></div>
      <div><Topics topics={row.topics}/>{!!book.chapters.length && <Topics chapter topics={book.chapters}/>}</div>
    </div>:<div className="pgd-main"><Composition {...p}/><Recent {...p} all={()=>open('records')}/></div>}
    <footer>
      <button onClick={back}>返回台账</button>
      {pane?<button className="pgd-primary" onClick={close}>返回个人平时分</button>:<>
        {book.canEdit && <button onClick={()=>open('edit')} className="pgd-edit">{editLabel}</button>}
        <button onClick={()=>chat()}><MessageCircle/>发私信</button>
        <button onClick={()=>chat('请核对「'+group.course+'」近期的出勤和作业记录，有疑问可以直接回复我。')}><Send/>发送提醒</button>
        <button onClick={()=>go({page:'agent',groupId,q:'请围绕「'+focus+'」给出三条复习建议和一道巩固题。'})}><BunnyIcon/>问小铃</button>
        <button className="pgd-primary" onClick={()=>chat('关于「'+focus+'」，请举例说明关键条件和解题步骤，把过程回复给我吧。')}>定向巩固<ArrowRight/></button>
      </>}
    </footer>
  </div>;
}

export function DesktopGradeDetail(p:Props) {
  return p.row?<IndividualPage {...p} row={p.row}/>:<RulePage {...p}/>;
}
