import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Award, BookOpen, Bookmark, Check, ChevronRight, FileText, Flag, Hand, History,
  MessageCircle, NotebookPen, Rewind, Search, Shuffle, Smile, UserRoundCheck } from 'lucide-react';
import type { Panel } from './Interactions';
import type { Controls } from './auth';
import type { Reply, Round } from './activity';
import type { LessonList } from './lesson';
import { attendance, lectureTitle, pacePercent } from './classroom-summary';
import type { MaterialList } from './material-api';
import { fileSize } from './MaterialTools';
import { useAcademic, type Group, type Navigate } from './study';
import './mobile-discussion.css';

function HandEvaluation({reply,saving,interact}:Pick<Panel,'saving'|'interact'> & {reply:Reply}) {
  const {id,revision,points,label,name}=reply;
  const evaluate=(value:number,tag:string)=>interact('evaluate',{responseId:id,revision,points:value,label:tag});
  return <div className="dl-eval">
    <div className="dl-points">
      {[1,2,3].map(value=><button type="button" key={value} aria-pressed={points===value}
        aria-label={name+' 本轮设为 '+value+' 分'} disabled={saving} onClick={()=>evaluate(value,label)}>
        <Award size={17}/>+{value} 分
      </button>)}
    </div>
    <div className="dl-evals">
      {['推导严谨','思路清晰','直觉敏锐','积极互动','需课后引导'].map(tag=><button type="button" key={tag}
        aria-pressed={tag===label} disabled={saving} onClick={()=>evaluate(points,tag)}>{tag}</button>)}
    </div>
  </div>;
}

// The displayed roster is always a projection of the current live snapshot.
// Only the server chooses the result of a random call.
function TeacherHand({lesson,round,interact,saving,children,raised,total}:Panel & {
  round:Round; children:ReactNode; raised:Reply[]; total:number;
}) {
  const [query,search]=useState('');
  const [showAll,expand]=useState(false);
  const [selection,select]=useState('');
  const called=round.responses.filter(r=>r.status==='approved' || r.status==='confirmed');
  const unavailable=new Set(called.map(r=>r.memberId));
  const numbers=new Map(lesson.roster?.map(s=>[s.memberId,s.number]));
  const eligible=lesson.roster?.filter(s=>s.status==='present' && !unavailable.has(s.memberId)) || [];
  const matches=eligible.filter(s=>(s.name+' '+s.number).includes(query.trim()));
  const selected=eligible.some(s=>s.memberId===selection) ? selection : '';
  const queue=called.filter(r=>r.status==='approved');
  const now=queue.at(-1) || called.at(-1);
  const call=(memberId?:string)=>interact('call',{activityId:round.id,memberId},()=>select(''));
  const expanded=showAll || !!query.trim();
  return <>
    {!!raised.length && <section className="dl-pending">
      <div className="dl-row"><h3><Hand size={18}/>正在抢答</h3><small>{total} 人</small></div>
      {raised.map((r,i)=><div key={r.id} className="dl-row dl-contact">
        <i>{i+1}</i><b>{r.name}</b><small>{numbers.get(r.memberId)}</small>
        <button type="button" className="dl-main" aria-label={'批准抢答 '+r.name} disabled={saving}
          onClick={()=>interact('approve',{responseId:r.id,revision:r.revision})}>同意回答</button>
      </div>)}
    </section>}
    <section className="dl-draw">
      <div className="dl-curtain">
        <div>
          <span>{now?'本轮互动':'课堂点名'}</span>
          <h2 aria-live="polite">{queue.length>1 ? queue.length+' 人待确认' : now?.name || '谁来回答？'}</h2>
          <button type="button" className="dl-main" aria-label="随机点名"
            disabled={saving || !eligible.length} onClick={()=>call()}><Shuffle size={16}/>{now?'换一位':'随机抽人'}</button>
        </div>
        <div className="dl-drawcard"><span aria-hidden="true" className="md-bunny" data-ling={now?'greet':'curious'}/></div>
      </div>
      {now?.status==='confirmed' && <HandEvaluation reply={now} saving={saving} interact={interact}/>}
    </section>
    <section>
      <div className="dl-row dl-heading">
        <h3>指定互动</h3>
        <label className="dl-search"><Search size={16}/>
          <input type="search" aria-label="搜索点名名单" placeholder="姓名/学号" value={query}
            onChange={e=>search(e.target.value)}/>
        </label>
        <button type="button" className="dl-link" aria-expanded={expanded}
          onClick={()=>{expand(!expanded);search('');}}>{expanded?'收起':'全部'}<ChevronRight size={14}/></button>
      </div>
      <div className={'dl-portraits no-scrollbar'+(expanded?' is-expanded':'')}>
        {(expanded?matches:eligible.slice(0,10)).map(s=><button type="button" key={s.memberId}
          disabled={saving} aria-label={s.name+' · '+s.number} onClick={()=>call(s.memberId)}>
          <i>{Array.from(s.name).at(-1)}</i>{s.name}
        </button>)}
        {!matches.length && <p className="dl-empty">{query?'没有找到这位同学':'暂无可点名学生'}</p>}
      </div>
    </section>
    {children}
    {!!eligible.length && <div className="md-manual">
      <select aria-label="点名学生" disabled={saving} value={selected} onChange={e=>select(e.target.value)}>
        <option value="">按学号点名</option>
        {eligible.map(s=><option key={s.memberId} value={s.memberId}>{s.name} · {s.number}</option>)}
      </select>
      <button type="button" className="dl-link" disabled={!selected || saving} onClick={()=>call(selected)}>
        <UserRoundCheck size={16}/>指定点名
      </button>
    </div>}
  </>;
}

function StudentHand({lesson,round,interact,saving}:Panel & {round?:Round}) {
  const reply=round?.responses[0];
  const called=reply?.status==='approved';
  const raised=reply?.status==='raised';
  const done=reply?.status==='confirmed';
  const present=lesson.status==='present';
  const revision=reply && {responseId:reply.id,revision:reply.revision};
  return <section className="dl-raised" data-called={called || done} data-waiting={raised}>
    <h2>{called?'老师邀请你发言':done?'已确认回答':raised?'等待老师同意':'课堂抢答'}</h2>
    {called || done ? <div className="dl-onstage">
      <span className="md-bunny" aria-hidden="true" data-ling="greet"/>
      <b>{reply.label || reply.points ? <>{reply.label}{!!reply.points && ' +'+reply.points+' 分'}</> : reply.name}</b>
      {called && revision && <button type="button" className="dl-main" aria-label="确认回答" disabled={saving || !present}
        onClick={()=>interact('confirm',revision)}><Check size={18}/>我准备好了</button>}
    </div> : <>
      <div className="dl-ripple">
        <button type="button" className="dl-buzzer" aria-pressed={raised}
          disabled={saving || !round || !present}
          aria-label={raised?'撤回举手':'举手抢答'}
          onClick={()=>{
            if (raised && revision) interact('withdraw',revision);
            else if (round) interact('raise',{activityId:round.id});
          }}>
          <span className="md-bunny" aria-hidden="true" data-ling={raised?'greet':'curious'}/>
          <span><Hand size={20}/>{raised?'取消抢答':'举手抢答'}</span>
        </button>
      </div>
      <p>{!present?'签到后可抢答':!round?'等待老师发起抢答':raised?'正在排队':lesson.groups.map(g=>g.groupName).join('、')}</p>
    </>}
  </section>;
}

export function MobileHand(props:Panel & {
  feedback:()=>void; composer:ReactNode;
  response:(reply:Reply,closed:boolean,number?:string)=>ReactNode;
}) {
  const {lesson,teacher,interact,saving,feedback,composer,response}=props;
  const [selection,pick]=useState('');
  const [filter,setFilter]=useState({id:'',query:'',limit:16});
  const rounds=lesson.activity.rounds.filter(r=>r.kind==='hand').sort((a,b)=>b.round-a.round);
  const active=rounds.find(r=>!r.closedAt && !lesson.endedAt);
  const current=rounds.find(r=>r.id===selection) || rounds[0];
  const open=!!active && current===active;
  const replies=current?.responses.filter(r=>!teacher || r.status!=='withdrawn') || [];
  const numbers=new Map(lesson.roster?.map(s=>[s.memberId,s.number]));
  const id=current?.id || '';
  const {query,limit}=filter.id===id ? filter : {query:'',limit:16};
  const term=query.trim().toLocaleLowerCase();
  const large=teacher && (replies.length>16 || !!query);
  const found=replies.filter(r=>!term ||
    (r.name+' '+(numbers.get(r.memberId) || '')).toLocaleLowerCase().includes(term));
  // Give priority to the approval queue, without losing a student's position
  // within it. The search and page limit cover pending and completed replies.
  const raised=found.filter(r=>open && r.status==='raised');
  const waiting=found.filter(r=>open && r.status==='approved');
  const history=found.filter(r=>!open || r.status==='confirmed' || r.status==='withdrawn');
  const available=Math.max(0,limit-raised.length);
  const points=history.reduce((sum,r)=>sum+r.points,0);
  const records=<>
    {teacher && waiting.slice(0,available).map(r=>response(r,false,numbers.get(r.memberId)))}
    <section className="dl-history">
      <div className="dl-row dl-heading">
        <h3>互动记录 <small>{history.length}</small></h3>
        {!teacher && points>0 && <b className="dl-bonus">本轮 +{points} 分</b>}
      </div>
      {!history.length && <p className="dl-empty">{rounds.length>1?'本轮暂无互动记录':'本堂暂无互动记录'}</p>}
      {history.slice(0,Math.max(0,available-waiting.length)).map(r=>response(r,!open,numbers.get(r.memberId)))}
    </section>
  </>;
  const tools=<div className="md-more">
      {current && <select aria-label="查看轮次" value={current.id}
        onChange={e=>pick(e.target.value===rounds[0].id?'':e.target.value)}>
        {rounds.map(r=><option key={r.id} value={r.id}>第 {r.round} 轮 · {r.closedAt?'已结束':'进行中'}</option>)}
      </select>}
      {open && teacher && <button type="button" className="dl-silent" disabled={saving}
        onClick={()=>interact('collect',{activityId:current.id})}>结束抢答</button>}
      <button type="button" className="dl-link" onClick={feedback}><MessageCircle size={17}/>反馈</button>
    </div>;
  return <div className="md-hands">
    {large && <>
      {tools}
      <div className="dl-row dl-heading">
        <h3>本轮 {found.length} 人</h3>
        <label className="dl-search"><Search size={16}/>
          <input type="search" value={query} aria-label="查找课堂回答" placeholder="姓名或学号"
            onChange={e=>setFilter({id,query:e.target.value,limit:16})}/>
        </label>
      </div>
      {!found.length && <p className="dl-empty">没有匹配的回答</p>}
    </>}
    {current?.prompt && <p className="md-prompt">{current.prompt}</p>}
    {open && teacher && <TeacherHand {...props} round={current} key={current.id}
      total={raised.length} raised={raised.slice(0,limit)}>{records}</TeacherHand>}
    {!active && teacher && !lesson.endedAt && <div className="md-panel">{composer}</div>}
    {!teacher && !lesson.endedAt && (!current || open) && <StudentHand {...props} round={active}/>}
    {active && !open && <button type="button" className="dl-main" onClick={()=>pick('')}>
      返回进行中的第 {active.round} 轮</button>}
    {!(teacher && open) && records}
    {found.length>limit && <button type="button" className="dl-link"
      onClick={()=>setFilter({id,query,limit:limit+16})}>显示更多回答</button>}
    {!large && tools}
  </div>;
}

type RecapTab = 'notes' | 'library' | 'questions';

function StudentNotes({lesson,interact,saving,go,title}:Panel & {go:Navigate;title:string}) {
  const {saved,recap,rounds,feedback}=lesson.activity;
  const round=rounds.reduce((n,r)=>Math.max(n,r.round),0);
  const mine=feedback.find(r=>r.round===round)?.mine;
  const canVote=!lesson.endedAt && lesson.status==='present';
  const groupId=lesson.groups[0].id;
  return <section className="dl-page">
    <div className="dl-row dl-heading">
      <h3><NotebookPen size={18}/>课堂笔记</h3>
      <button type="button" className="dl-link" aria-pressed={saved} disabled={saving}
        aria-label={saved?'取消收藏':'收藏本节'} onClick={()=>interact('bookmark',{saved:!saved})}>
        <Bookmark size={17} fill={saved?'currentColor':'none'}/>{saved?'已收藏':'收藏笔记'}
      </button>
    </div>
    {recap ? <ol>{recap.summary.split(/\r?\n/).filter(line=>line.trim()).map((line,i)=>
      <li key={i}><b>{i+1}</b><p>{line}</p></li>)}</ol> : <p className="dl-empty">老师还未发布小结</p>}
    <button type="button" className="dl-ask" onClick={()=>go({page:'agent',groupId,
      q:'结合《'+title+'》的核心要点，出 1 道理解自测题考我。'})}>
      <span className="md-bunny" data-ling="smile" aria-hidden="true"/>
      <span>让小铃出一道自测题</span><ArrowUpRight size={16}/>
    </button>
    {canVote && <>
      <div className="dl-row dl-heading"><h3>听课节奏</h3><small>匿名反馈</small></div>
      <div className="dl-actions dl-pace">
        <button type="button" aria-pressed={mine==='good'} disabled={saving}
          onClick={()=>interact('pace',{round,pace:'good'})}><Smile size={17}/>节奏正好</button>
        <button type="button" aria-pressed={mine==='fast'} disabled={saving}
          onClick={()=>interact('pace',{round,pace:'fast'})}><Rewind size={17}/>想慢一点</button>
      </div>
    </>}
  </section>;
}

export function MobileRecap(props:Panel & {
  auth:Controls; go:Navigate; links:ReactNode; discussion:ReactNode; details:ReactNode; editor:ReactNode;
}) {
  const {auth,go,lesson,teacher,discussion,editor,details,links}=props;
  const [tab,select]=useState<RecapTab>('notes');
  const first=lesson.groups[0];
  const groupId=lesson.groups.length===1 ? first.id : undefined;
  const {data:group}=useAcademic<Group>(auth,'detail',{groupId},!!groupId && !lesson.endedAt);
  const {data:files}=useAcademic<MaterialList>(auth,'/materials/list',
    {library:'course',groupId,lessonId:lesson.id,orderBy:'category',limit:6},!!groupId);
  const {data:past}=useAcademic<LessonList>(auth,'/lessons/list',{groupId,history:true,limit:1});
  // Do not attribute the next scheduled lecture to an archived lesson.
  const day=new Date(Date.parse(lesson.startedAt)+8*3600000).toISOString().slice(0,10);
  const title=lesson.endedAt && groupId ? lectureTitle(first) : (group && group.lectureOn===day && [
    group.lectureNo && '第 '+group.lectureNo+' 讲',group.lectureTitle
  ].filter(Boolean).join(' · ')) || first.name;
  const {feedback,rounds,questions,score}=lesson.activity;
  const latestQuiz=rounds.filter(r=>r.kind==='quiz').sort((a,b)=>b.round-a.round)[0];
  const calls=rounds.filter(r=>r.kind==='hand').reduce((n,r)=>n+r.count,0);
  const pace=pacePercent(feedback);
  const stats=teacher
    ? [['出勤',lesson.present+'/'+lesson.total],['互动',calls+' 次'],['同频',pace==null?'暂无反馈':pace+'%']]
    : [['考勤',attendance(lesson.status)],
       ['互动加分','+'+score+' 分'],['随堂快答',latestQuiz?.responses.length?'已提交':'未作答']];
  const labels: Record<RecapTab,string>={
    notes:teacher?'课堂复盘':'核心要点',
    library:'资料'+(files?' '+files.total:''),
    questions:(teacher?'疑问 ':'提问 ')+questions.length,
  };
  const sections:RecapTab[]=teacher ? ['notes','questions','library'] : ['notes','library','questions'];
  return <>
    <section className="dl-ledger">
      <div className="dl-covertitle"><span><BookOpen size={16}/>{title}</span><i aria-hidden="true"/></div>
      <div className="dl-stats">{stats.map(([label,value])=>
        <div key={label}><b>{value}</b><small>{label}</small></div>)}</div>
    </section>
    <div className="dl-segments" role="group" aria-label={teacher?'复盘内容分区':'小结内容分区'}>
      {sections.map(key=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>select(key)}>
        <span>{labels[key]}{teacher && key==='questions' && questions.some(q=>!q.resolved) && <i/>}</span>
      </button>)}
    </div>
    {tab==='notes' && <>
      {teacher?<div className="md-panel">{editor}</div>:<StudentNotes {...props} title={title}/>}
      <button type="button" className="dl-archive" onClick={()=>go({page:'history',groupId,initialGroup:groupId})}>
        {teacher?<History size={17}/>:<Flag size={17}/>}{teacher?'往期复盘':'往期小结'}
        <span>{!groupId?'全部课程':past && past.total+' 讲'}</span><ChevronRight size={16}/>
      </button>
      <div className="md-panel">
        {!teacher && lesson.activity.recap && <small>课型 · {lesson.activity.recap.kind}</small>}
        {details}
      </div>
    </>}
    {tab==='questions' && <div className="md-panel">{discussion}</div>}
    {tab==='library' && files && <section>
      <h3 className="dl-heading">本节课件</h3>
      {!files.total && <p className="dl-empty">本节暂无课件</p>}
      {files.items.map(item=><button type="button" key={item.id} className="dl-file" disabled={props.saving}
        onClick={()=>go({page:'material',materialId:item.id,groupId:item.groupId || undefined})}>
        <i><FileText size={19}/></i>
        <span><b>{item.title}</b><small>{item.format.toUpperCase()} · {fileSize(item.byteSize)}</small></span>
        <ChevronRight size={17}/>
      </button>)}
    </section>}
    <div className="md-links">{links}</div>
  </>;
}
