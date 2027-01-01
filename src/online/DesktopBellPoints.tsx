import { useEffect, useRef, useState } from 'react';
import { ArrowRight, NotebookText } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import type { Group } from './agent-request';
import type { Controls } from './auth';
import type { Lesson, LessonList } from './lesson';
import { errorText, type Navigate, useAcademic } from './study';
import { Pending } from './StudyTools';
import './desktop-bell-points.css';

type Props = {auth:Controls; group:Group; go:Navigate; outline:(lessonId:string,question:string)=>void};
type Point = {
  id:string; body:string; votes:number; resolved:boolean;
  lessonId:string; lecture:string; merged:string; suggestion?:string;
};
const started = new Intl.DateTimeFormat('zh-CN',{
  timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});

// One row per question. Votes are unique for a question and its author cannot
// vote. Adding counts across similar questions would double-count students.
function pointsFor(lesson:Lesson,groupId:string):Point[] {
  const group=lesson.groups.find(g=>g.id===groupId);
  if (!lesson.endedAt || !group) throw new Error('课堂已变更，请重新加载。');
  const lecture=group.lectureNo?'第 '+group.lectureNo+' 讲':started.format(new Date(lesson.startedAt));
  const merged=lesson.groups.length>1?lesson.groups.map(g=>g.groupName).join('、'):'';
  const suggestion=lesson.activity.recap?.summary.match(/(?:^|\n)下节建议[：:]\s*([^\n]+)/)?.[1];
  return lesson.activity.questions.map(({id,body,votes,resolved})=>({
    id,body,votes,resolved,lessonId:lesson.id,lecture,merged,suggestion,
  }));
}

export function DesktopBellPoints(props:Props) {
  const [limit,change]=useState(3);
  const {group}=props;
  return <section className="db-points">
    <div className="dbp-header">
      <h2>{group.name}{!group.name.endsWith('班') && ' 班'}</h2>
      <select aria-label="查看课次范围" value={limit} onChange={e=>change(Number(e.target.value))}>
        {[1,3,5].map(n=><option key={n} value={n}>最近 {n} 讲</option>)}
      </select>
    </div>
    <Recent key={group.id+limit} {...props} limit={limit}/>
  </section>;
}

function Recent(props:Props & {limit:number}) {
  const {auth,group,limit}=props;
  const {data,error,reload}=useAcademic<LessonList>(auth,'/lessons/list',
    {history:true,teaching:true,groupId:group.id,limit});
  useEffect(()=>{
    const resume=()=>{if(!document.hidden) reload();};
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[reload]);
  if (!data) return <Pending error={error} reload={reload}/>;
  if (!data.items.length) return <p className="dbp-quiet">本班暂无已结束的课堂</p>;
  return <Questions {...props} data={data} reload={reload}/>;
}

function Questions({auth,group,go,outline,data,reload}:Props & {data:LessonList;reload:()=>void}) {
  const [selected,choose]=useState('');
  const [rows,set]=useState<Point[]>();
  const [error,fail]=useState('');
  const client=useRef(auth.academic);
  client.current=auth.academic;
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    // If any source loses access, discard the entire ranking instead of
    // presenting a partial result as the complete class.
    Promise.all(data.items.map(async row=>{
      const lesson=await client.current<Lesson>('/lessons/detail',{lessonId:row.id},signal);
      return pointsFor(lesson,group.id);
    })).then(results=>{
      if (!signal.aborted) set(results.flat().sort((a,b)=>b.votes-a.votes || Number(a.resolved)-Number(b.resolved)));
    },reason=>{if(!signal.aborted) fail(errorText(reason));});
    return ()=>controller.abort();
  },[data,group.id]);
  if (!rows) return <Pending error={error} reload={reload}/>;
  const item=rows.find(row=>row.id===selected) || rows[0];
  if (!item) return <p className="dbp-quiet">最近 {data.items.length} 讲暂无课堂疑问</p>;
  return <div className="dbp-grid">
    <div className="dbp-list" role="group" aria-label="按同问人数排序">
      {rows.map(row=><button key={row.id} aria-pressed={item===row} onClick={()=>choose(row.id)}>
        <strong>{row.body}</strong>
        <b title={'1 人提问，'+row.votes+' 人同问'}>{row.votes+1} 人</b>
        <small>{row.lecture}　·　{row.resolved?'课堂已讲':'待跟进'}{row.merged && '　·　合班'}</small>
      </button>)}
    </div>
    <div className="dbp-side">
      <div className="dbp-body" key={item.id}>
        <div><BunnyIcon/>小铃</div>
        <h3>{item.body}</h3>
        <p>1 人提问，{item.votes} 人同问。{item.resolved?'课堂已讲解。':'这道问题还未讲解。'}</p>
        {item.merged && <p>合班统计　{item.merged}</p>}
        {item.suggestion && <p>本讲复盘建议　{item.suggestion}</p>}
      </div>
      <button className="dbp-source" onClick={()=>go({page:'history',groupId:group.id,lessonId:item.lessonId,
        archiveTab:'doubts',archiveItem:item.id})}><NotebookText/>{item.lecture}　·　课堂疑问</button>
      <button className="dbp-go" onClick={()=>outline(item.lessonId,item.body)}>
        看 10 分钟复讲提纲 <ArrowRight/>
      </button>
    </div>
  </div>;
}
