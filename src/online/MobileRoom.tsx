import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ellipsis, FolderOpen, SwatchBook, X } from 'lucide-react';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { Projection } from './Projection';
import type { Controls } from './auth';
import type { Tool } from './Interactions';
import type { Lesson } from './lesson';
import type { MaterialList } from './material-api';
import { useAcademic } from './study';
import './mobile-room.css';

type Props = {
  auth:Controls; lesson:Lesson; teacher:boolean; active:Tool; choose:(next:Tool)=>void;
  saving:boolean; offline:boolean; finish:()=>void; back:()=>void; onAppearance:()=>void;
  links:ReactNode; children:ReactNode; remaining:string; open:boolean;
};

const date = new Intl.DateTimeFormat('zh-CN', {
  timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});

function Clock({lesson}:{lesson:Lesson}) {
  const [seconds,set] = useState(0);
  useEffect(()=>{
    if(lesson.endedAt) return;
    const received=Date.now();
    const elapsed=Date.parse(lesson.serverTime)-Date.parse(lesson.startedAt);
    const refresh=()=>set(Math.max(0,Math.floor((Date.now()-received+elapsed)/1000)));
    refresh();
    const timer=window.setInterval(refresh,1000);
    return ()=>window.clearInterval(timer);
  },[lesson.startedAt,lesson.serverTime,lesson.endedAt]);
  if(lesson.endedAt) return <span>课堂已结束</span>;
  const fmt=(n:number)=>String(n).padStart(2,'0');
  return <span>授课中 · {fmt(Math.floor(seconds/60))}:{fmt(seconds%60)}</span>;
}

export function MobileRoom({auth,lesson,teacher,active,choose,saving,offline,finish,back,onAppearance,
  links,children,remaining,open}:Props) {
  const tools=useRef<HTMLDialogElement>(null);
  const {groups,activity,endedAt}=lesson;
  const {data:materials}=useAcademic<MaterialList>(auth,'/materials/list',{
    library:'course',lessonId:lesson.id,groupId:groups[0].id,limit:1,orderBy:'category'
  },teacher && groups.length===1 && !offline);
  const groupNames=groups.map(g=>g.groupName).join('、');
  const title=teacher?groupNames:groups[0].name;
  const tabs=[
    ['attendance','签到',teacher && lesson.roster?.some(r=>r.status==='pending')],
    ['hand','互动',activity.rounds.some(r=>r.kind==='hand' && !r.closedAt) ||
      teacher && activity.questions.some(q=>!q.resolved)],
    ['quiz',teacher?'快问':'快答',activity.rounds.some(r=>r.kind==='quiz' && !r.closedAt)],
    ['recap',teacher?'复盘':'小结',!teacher && !!activity.recap && !activity.saved],
  ] as const;
  const selected=active==='feedback'?'hand':active;
  return <article className={'ls-room mr-room muse-subpage dl-room '+(teacher?'dl-teacher ls-teacher':'dl-student')}
    data-version={lesson.version} data-active={active}>
    <div className="mr-top">
      <header className="mr-heading">
        <button type="button" aria-label="返回" data-trial-back="page" disabled={auth.busy} onClick={back}>
          <SoftBackIcon size={24}/>
        </button>
        <div className="mr-title">
          <h1 aria-label="我的课堂" title={title}>{title}</h1>
          <div>{!teacher && groupNames+' · '}<Clock lesson={lesson}/></div>
        </div>
        <div className="mr-actions">
          <button type="button" aria-label="课堂工具" aria-haspopup="dialog" onClick={()=>tools.current?.showModal()}>
            {teacher ? <><FolderOpen size={19}/>{!!materials?.total && <b>{materials.total}</b>}</> : <Ellipsis size={20}/>}
          </button>
          {teacher && !endedAt && !offline && <button type="button" disabled={saving} onClick={finish}>下课</button>}
        </div>
      </header>
      <div className="dl-nav" role="group" aria-label="课堂工具">
        {tabs.map(([key,label,busy])=><button key={key} type="button"
          aria-pressed={selected===key} onClick={()=>choose(key)}>
          <span>{label}{!endedAt && busy && <i aria-hidden="true"/>}</span>
        </button>)}
      </div>
    </div>
    <div className="dl-body" key={active}>{children}</div>
    <dialog className="ms-sheet mr-sheet" ref={tools} aria-label="课堂工具"
      onClick={e=>{if(e.target===e.currentTarget) tools.current?.close();}}>
      <div className="ms-panel">
        <div className="ms-head"><h2>课堂工具</h2>
          <button type="button" aria-label="关闭" onClick={()=>tools.current?.close()}><X size={20}/></button>
        </div>
        <div className="ms-body">
          <strong>{groups[0].name} · {groupNames}</strong>
          <p>{date.format(new Date(lesson.startedAt))} 开始{endedAt?' · '+date.format(new Date(endedAt))+' 结束':
            open && !offline?' · 口令剩余 '+remaining:''}</p>
          {teacher && !endedAt && <Projection lesson={lesson} offline={offline}/>}
          {links}
          <button type="button" className="mr-theme" onClick={()=>{onAppearance();tools.current?.close();}}>
            <SwatchBook size={18}/>切换外观
          </button>
        </div>
      </div>
    </dialog>
  </article>;
}
