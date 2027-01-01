import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, ArrowUpRight, BookOpen, ChartNoAxesColumn, ChevronRight, CirclePlus,
  Clock3, FilePenLine, ListChecks, MessageCircle, Mic, MicOff, Presentation, RefreshCw, Search,
  SquarePen, SwatchBook,
} from 'lucide-react';
import { Dictation } from '../components/assistant/Dictation';
import { BunnyIcon } from '../components/assistant/Bunny';
import { errorText, useAcademic, type Group as Course } from './study';
import { Memory, Reply, useAsk, mobileWorkbench, type Board, type Props } from './Agent';
import type { Context, Run } from './agent-request';
import { AgentApproval } from './AgentApproval';
import { AgentFinish } from './AgentFinish';
import { AgentWeekly } from './AgentWeekly';
import { Pending } from './StudyTools';
import { DesktopBellMissing } from './DesktopBellMissing';
import { DesktopBellPoints } from './DesktopBellPoints';
import { DesktopBellSource } from './DesktopBellSource';
import './desktop-agent.css';

type DeskProps=Props & {context:Context};
type Ask=ReturnType<typeof useAsk>;
const titles:Record<string,string>={
  ask:'小铃', history:'最近对话', prompts:'常用提问', memory:'个人记忆', approval:'审批执行',
  weekly:'私有周报', finish:'课堂结束', points:'高频卡点', roster:'未交名单',
};
const tasks:Record<string,string>={ask:'课程提问',hint:'小铃思路',plan:'复习清单',explain:'错题讲解',outline:'资料提纲',review:'批改建议',quiz:'练习草稿'};
function leaveTool() {
  const warning=document.querySelector<HTMLElement>('.desk-bell [data-paper-leave]')?.dataset.paperLeave ||
    (document.querySelector('.desk-bell [data-edited=true]')?'离开将放弃本页尚未保存的内容。确认离开？':'');
  return !warning || window.confirm(warning);
}
const outlinePrompt='根据本讲的疑问，给我一份 10 分钟复讲提纲。';
const groupName=(name:string)=>name.endsWith('班')?name:name+' 班';

export default function DesktopAgent(props:DeskProps) {
  const {context,route}=props;
  const [current,select]=useState(route.groupId ?? context.groups[0]?.id);
  const group=context.groups.find(g=>g.id===current);
  // Once a class is changed, never reapply a deep link, paper or suggested targets.
  const [initial,keep]=useState(true);
  const [emptyTab,changeEmptyTab]=useState('ask');
  const choose=(id:string)=>{if(id!==current && leaveTool()){keep(false);select(id);}};
  const picker=<select aria-label="当前教学班" className="db-context" title={group && group.course+' / '+groupName(group.name)} value={group?.id??''} onChange={e=>choose(e.target.value)}>
    {!group && <option value="">请选择可访问的教学班</option>}
    {context.groups.map(g=><option key={g.id} value={g.id}>{g.course} / {groupName(g.name)}</option>)}
  </select>;
  if(!group && !props.desk) return mobileWorkbench(props,context,choose,emptyTab,changeEmptyTab);
  if(!group) return <div className="edu-body ag-root desk-bell">
    <header className="ag-head pc-head"><button aria-label="返回" onClick={props.desk?.back}><ArrowLeft/></button>
      <h1 aria-label="小铃工作台">小铃</h1>{picker}<span className="db-spacer"/>
      <button aria-label="切换外观" onClick={props.desk?.onAppearance}><SwatchBook/></button></header>
    <p className="edu-quiet">暂无可用的教学班，请重新选择。</p>
    <div className="db-links">
      <button onClick={()=>props.go({page:'assistant',tool:true})}>查询我的课程</button>
      <button onClick={()=>props.go({page:'materials',library:'tool'})}>检索资料</button>
    </div>
    <div className="db-scroll db-tool"><Memory auth={props.auth}/></div>
  </div>;
  return <Workspace key={group.id} {...props} group={group} picker={picker} choose={choose} route={initial?route:{page:'agent'}}/>;
}

function Workspace(props:Board & DeskProps & {picker:React.ReactNode;choose:(id:string)=>void}) {
  const {auth,user,group,go,route,desk,picker,context}=props;
  const teacher=user.active?.role==='teacher';
  const canPublish=teacher && group.canPublish;
  const links=['ask','memory',...(canPublish?['approval','weekly']:[]),...(teacher?['finish']:[])];
  const [tab,switchTo]=useState(links.includes(route.agentTab||'')?route.agentTab!:'ask');
  const [voice,unavailable]=useState(false);
  const [started,begin]=useState(false);
  const a=useAsk(props);
  if(!desk)return mobileWorkbench(props,context,props.choose,tab,switchTo,group,a);
  const {reply,busy,prompt,kind,open}=a;
  const paired=reply?.source.materialId || (!teacher && reply?.source.recipientId);
  const teacherOutline=teacher && !paired && reply?.kind==='outline' && reply.state==='completed';
  const chat=tab==='ask' && !voice && !!(reply || busy);
  const home=tab==='ask' && !chat && !voice;
  const deep=!!(route.q || route.materialId || route.recipientId || route.lessonId || route.researchId || route.agentTab);
  const title=chat ? (teacherOutline?'复讲提纲':reply?.source.materialId?'阅读讨论':tasks[kind]) : titles[tab];
  function visit(next:string) {
    if(next!==tab && !leaveTool())return false;
    unavailable(false);
    switchTo(next);
    return true;
  }
  function newChat() {
    if(!visit('ask'))return;
    open('ask');
    begin(false);
  }
  function back() {
    if (voice) unavailable(false);
    else if (tab!=='ask' && tab!==route.agentTab) visit('ask');
    else if (chat && !deep) newChat();
    else desk?.back();
  }
  function ask(task:string,question:string,lessonId?:string) {
    if(!visit('ask'))return;
    open(task,lessonId?{lessonId}:undefined,question);
    requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.desk-bell .db-composer textarea')?.focus());
  }
  function resume(item:Run) {
    if(!visit('ask'))return;
    open(item.kind,item.source,'',item);
  }
  const recent=(full:boolean)=><Recent {...props} full={full} resume={resume} all={()=>visit('history')}/>;
  const composer=<Composer {...{a,voice,teacher}} mode={context.mode} fail={()=>tab==='roster'?auth.notify('听写不可用，已保留输入的内容。'):unavailable(true)}
    prompts={()=>visit('prompts')} send={()=>{if(visit('ask')){begin(true);void a.start();}}}/>;
  const replyView=reply && <Reply {...props} key={reply.id} item={reply} animate={!a.past}
    refresh={a.refresh}/>;
  const active=home || voice;
  const historyButton=<button aria-label="对话历史" className="db-clock" onClick={()=>visit('history')}>
    <Clock3/>最近对话</button>;
  return <div className="edu-body mat-body ag-root desk-bell" data-page={tab} data-welcome={home} data-voice={voice}>
    <header className="ag-head pc-head">
      <button aria-label="返回" onClick={back}><ArrowLeft/></button>
      <h1 aria-label="小铃工作台">小铃</h1>
      {!active && <>
        {chat && <span className="db-trail">{teacher?groupName(group.name):group.course}</span>}
        <b className="db-trail">{title}</b>
      </>}
      <span className="db-spacer"/>
      <fieldset disabled={busy} className="db-head-actions">
        {!teacher && tab!=='history' && !voice && historyButton}
        {picker}
        {teacher && tab!=='history' && !voice && historyButton}
        {!active && <button onClick={newChat}><SquarePen/>新对话</button>}
      </fieldset>
      <button aria-label="切换外观" title="切换外观" onClick={desk.onAppearance}><SwatchBook/></button>
    </header>
    {home?<div className="db-home db-scroll">
      <Welcome {...props} teacher={teacher}/>
      {composer}
      <section className="db-suggest">
        {teacher?<><h2>常用提问</h2>
          <button onClick={()=>visit('roster')}><ListChecks/>核对未交作业名单<ArrowUpRight/></button>
          <button onClick={()=>visit('points')}><ChartNoAxesColumn/>汇总最近课堂复盘高频卡点<ArrowUpRight/></button>
          <button onClick={()=>ask('outline',outlinePrompt)}><Presentation/>生成下节课 10 分钟复讲提纲<ArrowUpRight/></button>
        </>:recent(false)}
      </section>
    </div>:voice?<div className="db-voice db-scroll">
      <div role="status"><i className="db-pet"/><h2>可以继续打字问我</h2>
        <p>麦克风不可用，已保留输入的内容。</p></div>{composer}
    </div>:tab==='history'?recent(true):tab==='prompts'?<div className="db-scroll db-library">
      <div className="db-banner"><h2>{group.course}</h2><span>{groupName(group.name)}　·　{tasks[kind]}</span><i className="db-pet"/></div>
      <Suggestions {...props} a={a} close={()=>visit('ask')}/>{recent(false)}
    </div>:tab==='roster' && teacher?<DesktopBellMissing {...{group,auth,go}}>{composer}</DesktopBellMissing>:
      tab==='points' && teacher?<DesktopBellPoints {...{auth,group,go}} outline={(id,q)=>ask('outline','针对「'+q+'」，'+outlinePrompt,id)}/>:
      tab==='ask'?<div className={'db-thread'+(paired?' db-split':teacherOutline?' db-plan':'')}>
        {paired && reply && <DesktopBellSource {...{group,auth,go,item:reply}}/>}
        <section className="db-chat">
          <div className="db-log db-scroll" key={reply?.id||'wait'}>
            {busy?<><p className="db-me">{prompt}</p><p role="status" className="db-busy"><BunnyIcon size={36}/>正在生成…</p></>
            :teacherOutline?<><p className="db-me">{reply.prompt}</p>
              <h3><BunnyIcon size={31}/>小铃</h3><p>{reply.answer?.replace(/^本地模板 · [^\n]+\n/,'').split('\n')[0]}</p>
              <p className="db-from">依据</p>
              <button className="db-line" onClick={()=>go(reply.source.lessonId?{page:'history',groupId:group.id,lessonId:reply.source.lessonId}:
                reply.source.materialId?{page:'material',groupId:group.id,materialId:reply.source.materialId}:{page:'detail',groupId:group.id,tool:true})}>
                <BookOpen/>{reply.title}<ArrowUpRight/></button></>:replyView}
          </div>
          {composer}
        </section>
        {teacherOutline && <div className="db-outline db-scroll">{replyView}</div>}
      </div>:
      <div className="db-scroll db-tool" key={tab}>
        {tab==='memory'?<Memory auth={auth}/>:tab==='approval' && canPublish?<AgentApproval auth={auth} go={go} groupId={group.id}
          desktopSender={user} versionId={route.agentVersion} initialTargets={route.agentTargets}/>:
          tab==='weekly' && canPublish?<AgentWeekly auth={auth} groupId={group.id}/>:
          tab==='finish' && teacher?<AgentFinish auth={auth} groupId={group.id} go={go}/>:null}
      </div>}
    <div className="db-links" role="group" aria-label="小铃功能">
      {links.map(k=><button key={k} aria-pressed={k===tab} disabled={busy} onClick={()=>{
        if(k==='ask' && (started || chat || voice))newChat();
        else visit(k);
      }}>{k==='ask'?'问小铃':titles[k]}</button>)}
      <span className="db-spacer"/>
      <button disabled={busy} onClick={()=>go({page:'detail',groupId:group.id,tool:true})}>打开课程</button>
      <button disabled={busy} onClick={()=>go({page:'assistant',tool:true})}>查询我的课程</button>
      <button disabled={busy} onClick={()=>go({page:'materials',library:'tool'})}>检索资料</button>
    </div>
  </div>;
}

function Welcome({user,auth,group,teacher}:Board & {teacher:boolean}) {
  const course=useAcademic<Course>(auth,'detail',{groupId:group.id},teacher);
  return <div className="db-welcome">
    <div className="db-scene" aria-hidden="true"><i/></div>
    <div><i/><h2>{teacher?Array.from(user.name)[0]+'老师好':'你好呀'}，我是小铃</h2>
      <p>{teacher?<>{groupName(group.name)}{course.data?'　·　'+course.data.memberCount+' 人':''}</>:'今天想一起弄懂哪一题？'}</p></div>
  </div>;
}

function Composer({a,mode,voice,fail,send,prompts,teacher}:{
  a:Ask;mode:string;voice:boolean;fail:()=>void;send:()=>void;prompts:()=>void;teacher:boolean;
}) {
  const {prompt,edit,busy,cancel,ready,remaining,error,selectors}=a;
  const input=useRef<HTMLTextAreaElement>(null);
  const enabled=!!(ready && prompt.trim() && !busy);
  const quota=mode==='off'?'本空间未启用生成，可继续手动操作。':
    (mode==='template'?'本地模板 · 不联网调用模型':'模型辅助 · 核对后使用')+' · 24 小时内还可生成 '+remaining+' 次';
  return <div className="db-compose-wrap">
    <form className="db-composer" onSubmit={e=>{e.preventDefault();if(enabled)send();}}>
      <textarea aria-label="给小铃的要求" ref={input} value={prompt} required maxLength={1500} disabled={busy}
        placeholder={teacher?'和小铃聊聊教学…':'给小铃发消息…'}
        onChange={e=>edit(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229){
          e.preventDefault();if(enabled)send();
        }}}/>
      <div className="db-actions">
        <button type="button" aria-label="常用提问" onClick={prompts} disabled={busy}><CirclePlus/><span>常用提问</span></button>
        <fieldset disabled={busy} className="db-fields">{selectors}</fieldset>
        {busy?<button type="button" className="db-cancel" onClick={()=>void cancel()}>取消生成</button>:<>
          <Dictation key={a.kind+JSON.stringify(a.source)} icon={voice?<MicOff/>:<Mic/>}
            onText={text=>{edit((prompt+text).slice(0,1500));input.current?.focus();}} onUnavailable={fail}/>
          <button type="submit" className="db-go" aria-label="生成草稿" title="生成草稿" disabled={!enabled}><ArrowUp/></button></>}
      </div>
    </form>
    {error && <div className="mat-error" role="alert">{error}</div>}
    <small className="db-quota" data-warn={mode==='off' || !remaining}>{quota}</small>
  </div>;
}

function Suggestions({group,user,a,close}:Board & {a:Ask;close:()=>void}) {
  const examples=a.kind==='explain'?['我的第一步错在哪里？','能换个角度讲解吗？','如何检查这道题的结果？']:
    user.active?.role==='teacher'?['如何用一个例子解释本讲的难点？','帮我设计一道随堂快问','把本节课整理成复讲提纲']:
    /电路原理|电路分析/.test(group.course)?['含受控源的电路怎么求等效电阻？','换路瞬间电容电压会变吗？','串联谐振为什么会出现过电压？']:
    /语文|文学/.test(group.course)?['第一人称叙述有什么局限？','举个倒叙的例子吧','怎么理解这段文字里的意象？']:
    ['帮我梳理本节课的重点','用一个例子解释难点','给我一道巩固练习'];
  return <div className="db-examples">{examples.map(question=><button key={question} onClick={()=>{
    if(!a.prompt.endsWith(question))a.edit((a.prompt?a.prompt+'\n'+question:question).slice(0,1500));
    close();
  }}><MessageCircle/>{question}<ArrowUpRight/></button>)}</div>;
}

function day(iso:string) {
  const date=new Date(iso);
  const today=new Date();
  const yesterday=new Date();
  yesterday.setDate(today.getDate()-1);
  return date.toDateString()===today.toDateString()?'今天':date.toDateString()===yesterday.toDateString()?'昨天':
    date.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'});
}

function Recent({auth,group,full,resume,all,user}:Board & {full:boolean;resume:(item:Run)=>void;all:()=>void}) {
  const [offset,page]=useState(0);
  const [q,search]=useState('');
  const [typed,type]=useState('');
  const [error,fail]=useState('');
  const selected=useRef<AbortController|null>(null);
  useEffect(()=>()=>selected.current?.abort(),[offset,q]);
  async function revisit(row:Run) {
    selected.current?.abort();
    const control=new AbortController();
    selected.current=control;
    fail('');
    try {
      const item=await auth.academic<Run>('/agent/result',{id:row.id},control.signal);
      if(!control.signal.aborted && item.groupId===group.id && item.id===row.id) resume(item);
    } catch(e) {
      if(!control.signal.aborted) { fail(errorText(e));reload(); }
    }
  }
  const limit=full?10:2;
  const result=useAcademic<{items:Run[];more:boolean}>(auth,'/agent/history',{groupId:group.id,offset,limit,q});
  const {data,reload}=result;
  useEffect(()=>{
    const update=()=>{if(!document.hidden)reload();};
    document.addEventListener('visibilitychange',update);
    return ()=>document.removeEventListener('visibilitychange',update);
  },[reload]);
  useEffect(()=>{
    const timer=window.setTimeout(()=>{page(0);search(typed.trim());},220);
    return ()=>window.clearTimeout(timer);
  },[typed]);
  return <section className={full?'db-library db-scroll':'db-previous'}>
    {full?<div className="db-find">
      <label><Search/><input type="search" aria-label="搜索对话" value={typed} maxLength={60}
        placeholder="搜索提问" onChange={e=>type(e.target.value)}/></label>
      <button onClick={reload}><RefreshCw/>刷新</button>
    </div>:<div className="db-row"><h2>接着上次聊</h2><button onClick={all}>全部<ChevronRight/></button></div>}
    {error && <p className="mat-error" role="alert">{error}</p>}
    {!data?<Pending {...result}/>:<>
      {!data.items.length && <p className="db-quiet">{q?'没有匹配的提问':'本班暂无可查看的对话'}</p>}
      {data.items.map((item,i)=>{
        const Icon=item.source.materialId?BookOpen:item.kind==='outline'?Presentation:item.kind==='plan'?ListChecks:FilePenLine;
        return <div key={item.id}>
          {full && (!i || day(data.items[i-1].createdAt)!==day(item.createdAt)) && <h3>{day(item.createdAt)}</h3>}
          <button className="db-record" onClick={()=>void revisit(item)}>
            <Icon/><strong>{item.prompt}</strong>
            <small>{user.active?.role==='teacher'?groupName(group.name):group.course+'　·　'+(item.source.materialId?'阅读':tasks[item.kind])}
              {item.state!=='completed' && '　·　'+(item.state==='running'?'生成中':item.state==='cancelled'?'已取消':'未完成')}</small>
            <ChevronRight/></button></div>;
      })}
      {full && (offset>0 || data.more) && <div className="db-pager">
        <button disabled={!offset} onClick={()=>page(offset-limit)}>上一页</button>
        <span>第 {1+offset/limit} 页</span><button disabled={!data.more} onClick={()=>page(offset+limit)}>下一页</button>
      </div>}
    </>}
  </section>;
}
