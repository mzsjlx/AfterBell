import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowRightLeft, BookOpen, BookOpenText, CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronRight, Download,
  FlaskConical, FolderOpen, LibraryBig, MapPin, NotebookPen, NotebookTabs, PencilLine, Plus,
  Search, SlidersHorizontal, UsersRound, X } from 'lucide-react';
import type { Controls } from './auth';
import type { components } from './generated/api';
import { LessonEntry } from './Lessons';
import { useLessons, type LessonList } from './lesson';
import type { MaterialList } from './material-api';
import { actionable, localStamp, taskLabel, useMobileFeed } from './MobileFeed';
import { dayNames, errorText, lectureText, timeText, useAcademic, useMutation, type Catalog, type Group, type Navigate,
  type Roster, type Route } from './study';
import { Pager, Pending, SearchField } from './StudyTools';
import { BookCoverArt } from '../components/mobile/BookCoverArt';
import './mobile-courses.css';
import './mobile-members.css';

type Result<T> = { data?:T; error?:string; reload:()=>void };
type CatalogProps = { route:Route; auth:Controls; go:Navigate; teacher:boolean; result:Result<Catalog>; openCourses:()=>void };
type DetailProps = { group:Group; auth:Controls; go:Navigate; teacher:boolean; enrollment:ReactNode; reload:()=>void };
type RosterProps = { route:Route; auth:Controls; go:Navigate; result:Result<Roster>; controls:ReactNode };
type Ledger = components['schemas']['LedgerDto'];

function Progress({ group }: {group:Group}) {
  return <span className="mc-progress" title="按学期起止日期计算" aria-label={'学期进度 '+group.termProgress+'%'}>
    <i><i style={{width:group.termProgress+'%'}}/></i>{group.termProgress}%
  </span>;
}

// The two endpoints page and sort differently. The course code follows the
// subject through search, a change of teaching group, and the weekly view.
function coverIndex(course:Group) {
  let tint=0;
  for(const ch of course.code || course.courseId) tint=(tint+ch.charCodeAt(0))%4;
  return tint;
}

function TeachingRows({auth,rows,go,single}:{auth:Controls;rows:Group[];go:Navigate;single:boolean}) {
  const summary=useAcademic<components['schemas']['SummaryDto']>(auth,'/grades/summary',{byGroup:true});
  const live=useLessons(auth);
  const pending=new Map(summary.data?.classes?.map(c=>[c.groupId,c.pending]));
  const active=new Set(live.error || live.offline ? [] : live.list?.items.flatMap(l=>l.groups.map(g=>g.id)));
  return <>
    {summary.error && <Pending error={summary.error} reload={summary.reload}/>}
    <div className="mc-shelf">{rows.map(g=>{
      const count=pending.get(g.id);
      return <button key={g.id} type="button" className="mc-time" aria-label={g.name+' · '+g.groupName}
        aria-describedby={'class-'+g.id} onClick={()=>go({page:'detail',groupId:g.id})}>
        <time className="mc-hour" dateTime={g.nextOn || undefined} title={dayNames[g.weekday]+' '+timeText(g.startMin)+'–'+timeText(g.endMin)}>
          <strong>{timeText(g.startMin)}</strong>{g.nextOn || '暂无排课'}
        </time>
        <i aria-hidden="true"/>
        <span className="mc-lesson" id={'class-'+g.id}>
          <strong>{g.groupName}<ChevronRight size={16}/></strong>
          <span>{!single && g.name+' · '}{g.status==='pending'?'待审核':lectureText(g) || '讲次待定'}</span>
          <small>{g.room || '地点待定'} · {g.memberCount} 人</small>
          {active.has(g.id) && <em>正在上课</em>}
          {!!count && <em>{count} 份待过目</em>}
        </span>
      </button>;
    })}</div>
  </>;
}

function CourseRow({ group:g, go, weekly, teacher, showGroup, index }: {
  group:Group; go:Navigate; weekly:boolean; teacher:boolean; showGroup?:boolean; index:number;
}) {
  const day=dayNames[g.weekday];
  const time=timeText(g.startMin);
  const title=g.name+' · '+g.groupName;
  const staff=g.teacherNames.join('、') || '教师待定';
  const tint=teacher ? index%4 : coverIndex(g);
  const open=()=>go({page:'detail',groupId:g.id});
  if(teacher) return <button type="button" className="mc-time" aria-label={title}
    data-tint={tint} onClick={open}>
    <span className="mc-hour"><strong>{time}</strong><small>{weekly?timeText(g.endMin):day}</small></span>
    <span className="mc-lesson">
      <strong>{g.groupName}</strong>
      <small>{g.name} · {g.room}</small>
      <small>{g.status==='pending'?'待审核':g.memberCount+' 人'}{g.canEdit?' · 主讲':''}</small>
    </span>
    <ChevronRight size={16}/>
  </button>;

  return <button type="button" className={weekly?'mc-time':'mc-book'} aria-label={title} title={title}
    data-tint={tint} onClick={open}>
    {weekly && <span className="mc-hour"><strong>{time}</strong>{timeText(g.endMin)}</span>}
    <span className="mc-jacket">
      <span className="mc-spine"/>
      <BookCoverArt index={tint} circuits={g.name.includes('电路')}/>
      {!weekly && <span className="mc-label">
        <strong data-long={g.name.length>=6}>{g.name}</strong>
        <span>{staff}{showGroup && ' · '+g.groupName}{g.status==='pending' && ' · 待审核'}</span>
      </span>}
    </span>
    <span className="mc-schedule">
      <b>{weekly?g.name+(showGroup?' · '+g.groupName:''):day+' '+time}</b>
      <span>{g.room}</span>
    </span>
    <Progress group={g}/>
  </button>;
}

export function MobileCatalog({ route, auth, go, teacher, result, openCourses }: CatalogProps) {
  const {data}=result;
  const term=data?.terms.find(t=>t.id===data.termId);
  const weekly=route.page==='schedule';
  const agenda=teacher && !weekly;
  const search=route.courseSearch || !!route.q;
  const searchBox=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(search && !route.q) searchBox.current?.querySelector('input')?.focus({preventScroll:true});
  },[search,route.q]);
  const rows=data?.items ?? [];
  // Only order a complete catalog here. Server pagination keeps its original order.
  const sorted=!teacher && !weekly && data?.total===rows.length ? [...rows].sort((a,b)=>a.code.localeCompare(b.code, 'zh-CN', {numeric:true})) : rows;
  const showGroup=(g:Group)=>search || data?.total!==rows.length || rows.some(x=>x.id!==g.id && x.name===g.name);
  const single=rows.length>0 && (agenda ? data?.offerings===1 : rows.every(g=>g.offeringId===rows[0].offeringId));
  const focused=agenda && !!route.offeringId && single && !search;
  const open=()=>go({page:teacher?'create':'enroll',termId:data?.termId || undefined});
  const source=route.initialGroup;
  const findPapers=(q?:string)=>go({page:teacher?'reviews':'papers',q});
  const findFiles=(q?:string)=>go(teacher ? {page:'materials',library:'personal',q} :
    {page:'materials',library:source?'course':'school',groupId:source,q});
  // Home search also understands the original shortcut words. Match a whole command
  // only, so a real course such as "课堂教学研究" still reaches the catalog.
  const submitSearch:Navigate=(next,replace)=>{
    if (source && next.q && !weekly) {
      const [word,...rest]=next.q.split(/\s+/);
      const query=rest.join(' ') || undefined;
      if (['作业','练习',...(teacher?['批阅','作业批阅']:[])].includes(word)) return findPapers(query);
      if (['资料','课件','教材','课程资料'].includes(word)) return findFiles(query);
      if (!query && ['小结','往期','往期小结','复盘','课堂复盘'].includes(word)) return go({page:'history'});
      if (!query && ['上课','课堂','签到','抢答','互动','快答'].includes(word)) return go({page:'detail',groupId:source});
    }
    go(agenda?{...next,offeringId:undefined}:next,replace);
  };
  return <section className="mc mc-catalog" data-teaching={teacher} data-agenda={agenda}>
    {agenda && data && !!rows.length && <button type="button" className="mc-teaching" data-long={single && rows[0].name.length>5}
      aria-label="切换课程" aria-haspopup="dialog" onClick={openCourses}>
      <small>{term?.name.replace(/([春夏秋冬])季?学期$/,'$1')}</small>
      <strong>{single?rows[0].name:'我的教学班'}<ChevronDown size={16}/></strong>
      <span>{data.total} 个班级<i/>共 {data.people} 人</span>
    </button>}
    <div className="mc-top">
      <h2>{weekly?'每周课表':teacher?'授课安排':term && !term.current?'学期课程':'本学期'}
        {data && !agenda && <em>{data.total} {teacher?'班':'门'}</em>}</h2>
      {!focused && <>
      {data && !!data.terms.length && <label className="mc-term"><select aria-label="选择学期" value={data.termId || ''}
        onChange={e=>go({...route,termId:e.target.value,initialGroup:undefined,offeringId:undefined,offset:0},true)}>
        {!data.termId && <option value="" disabled>选择学期</option>}
        {data.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>{teacher ? <ChevronDown size={14}/> :
        <span aria-hidden="true">{term?.name.replace(/([春夏秋冬])季?学期$/,'$1') || '选择学期'}</span>}</label>}
      {teacher ? <>
        {agenda && !rows.length && <button type="button" aria-label="切换课程" aria-haspopup="dialog" onClick={openCourses}><ArrowRightLeft size={17}/></button>}
        {!search && <button type="button" aria-label="查找课程" onClick={()=>go({...route,courseSearch:true},true)}><Search size={19}/></button>}
        <button type="button" aria-label="创建课程" onClick={open}><Plus size={21}/></button>
      </> : <button type="button" className="mc-switch" aria-haspopup="dialog" onClick={openCourses}>
        <ArrowRightLeft size={17}/>换课
      </button>}
      </>}
    </div>
    {search && <div className="mc-search" ref={searchBox}>
      <SearchField route={route} go={submitSearch} label="搜索课程"
        placeholder={source && !weekly ? teacher?'课程、资料、批阅或复盘':'课程、作业、课堂或小结':undefined}/>
      <button type="button" aria-label="取消搜索" onClick={()=>go({...route,courseSearch:false,q:undefined,offset:0},true)}><X size={19}/></button>
      {route.q && <button type="button" className="mc-ask" onClick={()=>go({page:'agent',q:route.q,
        groupId:single && rows[0].status==='approved'?rows[0].id:source})}>问小铃<ChevronRight size={15}/></button>}
    </div>}
    {!data ? <Pending {...result}/> : <>
      {!rows.length ? <div className="mc-blank"><BookOpen size={31}/>
        <b>{route.q?'没有匹配的课程':'暂无课程'}</b>
        {route.q && !weekly && <div className="mc-elsewhere">
          <button type="button" onClick={()=>findPapers(route.q)}>{teacher?'查批阅':'查作业'}</button>
          <button type="button" onClick={()=>findFiles(route.q)}>查资料</button>
        </div>}
        {route.q ? <button type="button" onClick={()=>go({...route,q:undefined,offset:0},true)}>清除筛选</button> :
          <button type="button" onClick={open}>{teacher?'新建教学班':'使用选课码'}</button>}
      </div> : weekly ?
        dayNames.slice(1).map((label,i)=>{
          const classes=rows.filter(g=>g.weekday===i+1);
          return !!classes.length && <section className="mc-day" key={label}>
            <h3>{label}</h3>
            {classes.map(g=><CourseRow key={g.id} group={g} index={rows.indexOf(g)} showGroup={showGroup(g)} {...{weekly,teacher,go}}/>)}
          </section>;
        }) :
        teacher ? <TeachingRows {...{auth,rows,go,single}}/> :
        <div className="mc-shelf">{sorted.map((g,i)=>
          <CourseRow key={g.id} group={g} index={i} showGroup={showGroup(g)}
            {...{go,teacher,weekly}}/>)}</div>}
      {!teacher && !!rows.length && <p className="mc-footnote">学期进度 · {term?.startsOn} 至 {term?.endsOn}</p>}
      <Pager route={route} go={go} total={data.total}/>
    </>}
  </section>;
}

export function EditSchedule({group:g,auth,close,reload}:Pick<DetailProps,'group'|'auth'|'reload'> & {close:()=>void}) {
  const scheduled=!!g.lectureOn && g.lectureOn===g.nextOn;
  const dialog=useRef<HTMLDialogElement>(null);
  const [dirty,changed]=useState(false);
  const [error,fail]=useState('');
  const {write,saving}=useMutation(auth);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  const cancel=()=>{ if(!saving && (!dirty || window.confirm('放弃未保存的授课安排？'))) close(); };
  return <dialog ref={dialog} className="ms-sheet mc-editor" aria-label="编辑授课安排"
    onCancel={e=>{e.preventDefault();cancel();}} onClick={e=>{if(e.target===e.currentTarget) cancel();}}>
    <div className="ms-panel">
      <div className="ms-head"><h2>编辑授课安排</h2><button type="button" aria-label="取消" disabled={saving} onClick={cancel}><X/></button></div>
      <form method="post" className="ms-body" onChange={()=>changed(true)} onSubmit={event=>{
        event.preventDefault();
        const values=new FormData(event.currentTarget);
        const text=(key:string)=>String(values.get(key) || '').trim();
        const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
        const startMin=minutes(text('start'));
        const endMin=minutes(text('end')) || 1440;
        if(startMin>=endMin || !text('name') || !text('room')) { fail('请检查班级名称、地点和起止时间'); return; }
        const lectureOn=text('lectureOn') || null;
        const lectureNo=Number(text('lectureNo')) || null;
        const lectureTitle=text('lectureTitle') || null;
        if (!lectureOn && (lectureNo || lectureTitle)) { fail('填写讲次或本讲标题时，请选择授课日期'); return; }
        fail('');
        write('edit',{groupId:g.id,scheduleVersion:g.scheduleVersion,groupName:text('name'),room:text('room'),
          weekday:Number(text('weekday')),startMin,endMin,
          ...((scheduled || lectureOn) && {lectureOn,lectureNo,lectureTitle})},()=>{
            close(); reload(); auth.notify('授课安排已更新');
          },e=>fail(errorText(e)));
      }}>
        <fieldset disabled={saving}>
          <label>教学班名称<input required name="name" maxLength={80} defaultValue={g.groupName}/></label>
          <label>上课地点<input required name="room" maxLength={80} defaultValue={g.room}/></label>
          <label>上课日<select name="weekday" defaultValue={g.weekday}>
            {dayNames.slice(1).map((day,i)=><option key={day} value={i+1}>{day}</option>)}
          </select></label>
          <div><label>开始时间<input required type="time" name="start" defaultValue={timeText(g.startMin)}/></label>
            <label>结束时间<input required type="time" name="end" defaultValue={timeText(g.endMin%1440)}/></label></div>
          <div className="mc-date">
            <label>授课日期<input type="date" name="lectureOn" defaultValue={scheduled?g.lectureOn!:''}/></label>
            <label>讲次<input type="number" inputMode="numeric" min={1} max={9999} name="lectureNo" placeholder="待定"
              defaultValue={scheduled?g.lectureNo ?? '':''}/></label>
          </div>
          <label>本讲标题<input name="lectureTitle" maxLength={120} defaultValue={scheduled?g.lectureTitle ?? '':''}/></label>
          {error && <section role="alert">{error}<button type="button" onClick={()=>{
            if(window.confirm('放弃本次修改并加载最新安排？')) {close();reload();}
          }}>重新加载</button></section>}
          <button type="submit" className="ms-done">{saving?'正在保存':'保存修改'}</button>
        </fieldset>
      </form>
    </div>
  </dialog>;
}

const ranges=['<60','60–69','70–79','80–89','90+'];
function Distribution({bands,choose,band}: {bands:number[];choose?:(i:number)=>void;band?:number}) {
  const peak=Math.max(...bands,1);
  return <div className="mc-distribution">{bands.map((n,i)=>{
    const height=choose ? n/peak*43+4 : n/peak*42+3;
    const inside=<><b>{n}</b><i style={{height:height+'px'}}/><small>{ranges[i]}</small></>;
    return choose ? <button type="button" aria-label={ranges[i]+' 分数段'} aria-pressed={i===band}
      onClick={()=>choose(i)} key={i}>{inside}</button> : <span key={i}>{inside}</span>;
  })}</div>;
}

export function MobileRoster({route,auth,go,result,controls}:RosterProps) {
  const {data}=result;
  const [filtering,filter]=useState(false);
  const {groupId}=route;
  const {data:group}=useAcademic<Group>(auth,'detail',{groupId});
  const exportSlot=document.getElementById('roster-export');
  const division=data?.classes.find(c=>c.id===route.classId);
  const filtered=!!route.q || !!route.classId || route.band!=null;
  // Keep the authorized roster scope, including the administrative class in merged groups.
  const ledger=(gradeExport=false)=>go({page:'ledger',groupId,gradeExport,
    q:route.q,classId:route.classId,band:route.band,gradeOrder:route.sort??'number'});
  return <section className="mc mc-roster">
    {data && group?.canPublish && exportSlot && createPortal(
      <button type="button" className="mm-export" aria-label="导出" onClick={()=>ledger(true)} disabled={auth.busy}>
        <Download size={16}/>导出
      </button>,exportSlot)}
    {data && <div className="mc-chart">
      <div>
        <small>教学班　{data.groupName}{!filtered && <span> · {data.total} 人</span>}</small>
        <div className="mm-average"><strong>{data.average??'—'}</strong><span>均分</span></div>
        <button type="button" onClick={()=>go({page:'ledger',groupId,ledgerTab:'rules'})}>评分构成<ChevronRight size={14}/></button>
      </div>
      {data.bands && <Distribution bands={data.bands} band={route.band}
        choose={i=>go({...route,band:route.band===i?undefined:i,offset:0},true)}/>}
    </div>}
    <div className="mm-tools">
      <div className="mc-filters">
        <SearchField route={route} go={go} label="搜索姓名或学号"/>
        <button type="button" aria-label="排序与筛选" aria-expanded={filtering} onClick={()=>filter(!filtering)}>
          <SlidersHorizontal size={15}/>{route.classId?'已筛选':route.sort==='name'?'姓名':'学号'}
        </button>
      </div>
      {filtering && controls}
      {route.classId && <button type="button" className="mc-clear" aria-label="清除行政班筛选"
        onClick={()=>go({...route,classId:undefined,band:undefined,offset:0},true)}>
        行政班　{division?.name ?? '已筛选'}<X size={14}/></button>}
      {data && <div className="mc-headings">
        {route.band!=null ? <button type="button" aria-label="清除分数段筛选"
          onClick={()=>go({...route,band:undefined,offset:0},true)}>
          {ranges[route.band]} 分 · {data.total} 人<X size={13}/></button> :
          <span>学生{filtered && ' · '+data.total+' 人'}</span>}
        <span>出勤</span><span>加分</span><span>总评</span>
      </div>}
    </div>
    {!data?<Pending {...result}/>:<>
      {data.items.map(s=><button key={s.memberId} type="button" className="mc-person"
        onClick={()=>go({page:'student',groupId:route.groupId,memberId:s.memberId})}>
        <span><i aria-hidden data-tint={s.name.charCodeAt(0)%4}>{Array.from(s.name).at(-1)}</i>
          <span><b>{s.name}</b><small>{s.number}</small></span></span>
        <span>{s.meetings ? s.attended+'/'+s.meetings : '—'}</span>
        <span>{s.bonus ? <b>{s.bonus>0?'+':''}{s.bonus}</b> : '—'}</span>
        <strong>{s.released??'—'}</strong><ChevronRight size={14}/>
      </button>)}
      {!data.items.length && <div className="edu-empty">{route.band!=null||route.q||route.classId?'没有匹配的成员':'暂无成员'}</div>}
      <Pager route={route} go={go} total={data.total}/>
      <button type="button" className="mm-ledger" onClick={()=>ledger()}>
        <ChartNoAxesCombined size={18}/>成绩台账<ChevronRight size={16}/></button>
    </>}
  </section>;
}

function CourseArchive({auth,group:g,go,teacher}:Pick<DetailProps,'auth'|'group'|'go'|'teacher'>) {
  const groupId=g.id;
  const feed=useMobileFeed(auth,g,teacher);
  const history=useAcademic<LessonList>(auth,'/lessons/list',{groupId,history:true,limit:1});
  const library=useAcademic<MaterialList>(auth,'/materials/list',{groupId,library:'course',limit:1,orderBy:'category'});
  const book=useAcademic<Ledger>(auth,'/grades/ledger',{groupId,limit:1},!teacher);
  const roster=useAcademic<Roster>(auth,'members',{groupId,metrics:true,limit:1},teacher);
  const count=history.data?.total;
  const size=library.data?.total;
  const task=feed.tasks?.find(actionable) ?? feed.tasks?.[0];
  const summary=feed.summary;
  const percent=summary?.groupAssigned ? Math.round((summary.groupSubmitted??0)*100/summary.groupAssigned) : null;
  const resources=()=>go({page:'materials',library:'course',groupId});
  const playback=()=>go({page:'history',groupId,initialGroup:groupId});
  const papers=()=>go({page:'papers',groupId});
  const reviews=()=>go({page:'reviews',groupId});
  const ledger=()=>go({page:'ledger',groupId});
  const problems=[feed,history,library,book,roster].filter(s=>s.error);
  return <>
    {teacher ? <>
      <div className="mc-links">
        <button type="button" aria-label="课程资料" onClick={resources}><FolderOpen/>课程资料<small>{size==null?'—':size+' 份'}</small></button>
        <button type="button" aria-label="课堂记录" onClick={playback}><NotebookTabs/>课堂复盘<small>{count==null?'—':count+' 讲'}</small></button>
        <button type="button" aria-label="班级成员" onClick={()=>go({page:'roster',groupId})}><UsersRound/>班级成员<small>{g.memberCount} 人</small></button>
      </div>
      <div className="mc-assess">
        <button type="button" aria-label="班级作业" onClick={papers}>
          <strong>作业与批阅</strong>
          <small>{g.canPublish && summary?.groupAssignments!=null ? summary.groupAssignments+' 项作业 · 收到 '+summary.groupSubmitted+' 份' : '班级作业'}</small>
        </button>
        {g.canPublish && <button type="button" aria-label="班级批阅" onClick={reviews}>
          {feed.pending?feed.pending+' 份待过目':'查看批阅'}<ChevronRight size={15}/></button>}
      </div>
      <button type="button" aria-label="班级成绩" className="mc-stats" onClick={ledger}>
        <strong>班级数据<ChevronRight size={16}/></strong>
        <span><b>{roster.data?.average??'—'}</b>已发布均分</span>
        <span><b>{percent==null?'—':percent+'%'}</b>作业提交率</span>
        {roster.data?.bands && <Distribution bands={roster.data.bands}/>}
      </button>
    </> : <>
      <div className="mc-section">
        <h2>本课练习{feed.pending!=null && feed.pending>0 && <em>{feed.pending} 待做</em>}</h2>
        <button type="button" aria-label="课程练习" onClick={papers}>全部练习<ChevronRight size={15}/></button>
      </div>
      {task ? <button type="button" className="mc-task" onClick={()=>go({page:'answer',recipientId:task.recipientId})}>
        <NotebookPen size={22}/><span><strong>{task.title}</strong>
          <small>{task.count} 题 · {actionable(task) ? localStamp(task.deadline)+' 截止' : taskLabel(task)}</small></span>
        <ArrowRight size={18}/>
      </button> : <p className="mc-no-task">{feed.error?'读取练习失败':feed.ready?'本课暂无练习':'正在读取练习…'}</p>}
      <div className="mc-section"><h2>学习档案</h2></div>
      <div className="mc-archive">
        <button type="button" aria-label="课程资料" onClick={resources}><LibraryBig size={21}/>
          <span><strong>课程资料</strong><small>{library.data?.items[0]?.title}</small></span>
          <small>{size!=null && size+' 份'}</small><ChevronRight size={15}/></button>
        <button type="button" aria-label="课堂记录" onClick={playback}><BookOpenText size={21}/>
          <span><strong>往期小结</strong><small>{history.data?.items[0] && localStamp(history.data.items[0].startedAt)}</small></span>
          <small>{count!=null && count+' 讲'}</small><ChevronRight size={15}/></button>
        <button type="button" aria-label="课程学情" onClick={ledger}><ChartNoAxesCombined size={21}/>
          <span><strong>平时分与学情</strong></span>
          <small>{book.data?.rows[0]?.scores.total==null ? book.data && '未发布' : book.data.rows[0].scores.total+' 分'}</small>
          <ChevronRight size={15}/></button>
      </div>
    </>}
    {problems.length>0 && <button className="mc-retry" type="button" onClick={()=>problems.forEach(r=>r.reload())}>
      部分内容未加载，重新读取</button>}
    <button type="button" className="mc-research" onClick={()=>go({page:'research',groupId})}>
      <FlaskConical size={19}/>课程研学<ChevronRight size={15}/></button>
  </>;
}

export function MobileDetail({auth,group:g,go,teacher,reload,enrollment}:DetailProps) {
  const [editing,edit]=useState(false);
  const approved=g.status==='approved';
  const [extraSlot,setExtraSlot]=useState<HTMLDivElement|null>(null);
  const planned=!!lectureText(g);
  const number=planned && g.lectureNo ? '第 '+g.lectureNo+' 讲' : '';
  const day=(g.nextOn || dayNames[g.weekday])+' '+timeText(g.startMin);
  const names=g.teacherNames.join('、') || '教师待定';
  return <section className="mc mc-detail" data-teaching={teacher}>
    <div className="mc-lead" data-approved={approved}>
      <div className="mc-poster">
        <small>{approved?number || g.termName:'等待学校审核'}</small>
        <strong>{(planned && g.lectureTitle) || (teacher?g.name:g.groupName)}</strong>
        {teacher && <p title={day+' – '+timeText(g.endMin)}><CalendarDays size={14}/>{day}</p>}
        <p>{teacher?<MapPin size={14}/>:names+' · '}<span>{g.room || '地点待定'}</span></p>
      </div>
      {approved && <LessonEntry key={g.id} auth={auth} group={g} teacher={teacher} go={go} hideHistory extraSlot={extraSlot}/>}
      {!teacher && <div className="mc-belt"><CalendarDays size={15}/><span>{day} – {timeText(g.endMin)}</span><Progress group={g}/></div>}
    </div>
    {approved && <CourseArchive {...{auth,go,teacher}} group={g}/>}
    {teacher && approved && <div ref={setExtraSlot}/>}
    <div className="mc-facts">
      {teacher && <span>{g.name} · {dayNames[g.weekday]} {timeText(g.startMin)} – {timeText(g.endMin)}</span>}
      <span>教学班 · {g.groupName}</span>
      <span>{g.code}{teacher && approved && (g.canPublish?' · 授课 · 可发放':' · 授课')}</span>
      <span>{teacher ? names : g.termName}</span>
      {g.canEdit && <button type="button" onClick={()=>edit(true)}><PencilLine size={16}/>编辑授课安排</button>}
    </div>
    {enrollment}
    {editing && <EditSchedule auth={auth} group={g} reload={reload} close={()=>edit(false)}/>}
  </section>;
}
