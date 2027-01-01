import { useEffect, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bell, BookOpen, ChartNoAxesCombined, ChartPie, ChevronRight, CircleHelp,
  ClipboardCheck, Copy, Folder, History, Info, Lock, NotebookTabs, Palette,
  Repeat2, Shield, SlidersHorizontal, Target, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { Appearance } from './Appearance';
import type { Controls, User } from './auth';
import type { LessonList } from './lesson';
import type { StudentTasks } from './paper-api';
import type { GradePreference } from './grade-api';
import type { components } from './generated/api';
import { actionable } from './MobileFeed';
import { trialVersion } from './AndroidTrial';
import { timeText, useAcademic, type Catalog, type Navigate, type Route } from './study';
import { useSettings } from './preference-device';
import { Preferences } from './Preferences';
import { DesktopPreferenceEditor } from './DesktopPreferenceEditor';
import { DesktopSecurity } from './DesktopSecurity';
import { DesktopSupport } from './DesktopSupport';
import './desktop-preferences.css';

type AccountPage='personal'|'security'|'spaces'|'settings'|'preferences'|'about'|'features'|'changelog'|'terms'|
  'devices'|'bind'|'password'|'remove';
type Props={
  auth:Controls; user:User; teacher:boolean; appearance:Appearance; go:Navigate;
  selectedId?:string; selectGroup?:(id:string)=>void; page:string; route?:Route; move:(target:AccountPage)=>void;
  preview:()=>void; profile:()=>void; back:()=>void; done:(message:string)=>void;
};
const pages:Record<string,string>={
  personal:'个人资料',goal:'学习目标与偏好',rules:'评分权重与助教规则',notices:'消息通知',quiet:'免打扰时段',
  reading:'通用设置',device:'存储空间与缓存',security:'账号与安全',bind:'绑定手机',password:'修改登录密码',
  devices:'登录设备管理',sessions:'登录设备管理',remove:'申请注销',privacy:'隐私与权限',policy:'隐私政策摘要',
  help:'帮助与反馈',feedback:'意见反馈',tickets:'我的反馈',about:'关于铃后',features:'功能介绍',
  changelog:'版本更新日志',terms:'用户服务协议',
};
const parents:Record<string,string>={
  quiet:'notices',device:'reading',policy:'privacy',sessions:'privacy',devices:'security',bind:'security',
  password:'security',remove:'security',feedback:'help',tickets:'help',features:'about',changelog:'about',terms:'about',
};
const entries=(teacher:boolean):[string,LucideIcon][]=>[
  ['appearance',Palette], teacher?['rules',ChartPie]:['goal',Target],['notices',Bell],['reading',SlidersHorizontal],
  ['security',Shield],['privacy',Lock],['help',CircleHelp],['about',Info],
];
function useLinks(p:Pick<Props,'move'|'preview'|'go'>) {
  return (id:string)=>{
    if(id==='appearance') return p.preview();
    if(id==='security'||id==='about'||id==='personal') return p.move(id);
    p.go({page:'preferences',preferenceTab:id});
  };
}
function avatar(user:User) {
  return <b className="pcf-face" aria-hidden="true">{Array.from(user.name.trim())[0]||'铃'}</b>;
}
function copy(user:User,notify:Controls['notify'],short=false) {
  const member=user.active;
  if(!member?.number) return null;
  return <button type="button" className="pcf-number" aria-label="复制编号" onClick={async()=>{
    try {await navigator.clipboard.writeText(member.number); notify('编号已复制');}
    catch {notify('复制失败，请选中编号后手动复制');}
  }}><span>{!short && (member.role==='teacher'?'工号 ':'学号 ')}{member.number}</span><Copy/></button>;
}
type Shortcut = [LucideIcon,string,()=>void,string?];
function row([Icon,label,open,note]:Shortcut) {
  return <button key={label} type="button" className="pcf-row" aria-label={label} onClick={open}>
    <Icon/><span>{label}</span>{note && <small>{note}</small>}<ChevronRight/>
  </button>;
}
function Header({p,title,parent,children}:{p:Props;title:string;parent?:string;children?:ReactNode}) {
  return <header className="pc-head pcf-head">
    <button type="button" aria-label="返回" disabled={p.auth.busy} onClick={p.back}><ArrowLeft/>{parent}</button>
    {parent && <span>/</span>}<h1>{title}</h1>{children}
  </header>;
}
function Subject({user,teacher}:{user:User;teacher:boolean}) {
  return <small>{teacher?'教师':'学生'} · {user.active?.workspaceName}</small>;
}
function Identity({p}:{p:Props}) {
  const {user,teacher,auth,move}=p;
  return <div className="pcf-record">
    <div>{avatar(user)}<strong>{user.name}</strong><span>{teacher?'教师':'学生'}</span></div>
    <dl>
      <div><dt>当前空间</dt><dd>{user.active?.workspaceName}</dd></div>
      <div><dt>{teacher?'工号':'学号'}</dt><dd>{copy(user,auth.notify,true) || '未设置'}</dd></div>
      {user.account && <div><dt>登录账号</dt><dd>{user.account}</dd></div>}
      <div><dt>绑定手机</dt><dd>{user.phone || '未绑定'}</dd></div>
    </dl>
    {row([Shield,'安全设置',()=>move('security')])}
    {row([Repeat2,'切换身份',()=>move('spaces')])}
  </div>;
}

function useProfileData(auth:Controls,teacher:boolean) {
  const shelf=useAcademic<Catalog>(auth,'catalog',{limit:100,...(teacher&&{agenda:true})});
  const lessons=useAcademic<LessonList>(auth,'/lessons/list',{history:true,limit:1,...(teacher?{teaching:true}:{journal:true})});
  const work=useAcademic<StudentTasks>(auth,'/papers/tasks',{},!teacher);
  const grade=useAcademic<components['schemas']['SummaryDto']>(auth,'/grades/summary',{},teacher);
  const goal=useAcademic<GradePreference>(auth,'/grades/preferences',{},!teacher);
  const errors=[shelf,lessons,work,grade,goal].filter(query=>query.error);
  return {catalog:shelf.data,lessons:lessons.data?.total,goal:goal.data?.studyMinutes,errors,
    pending:teacher?grade.data?.pending:work.data?.items.filter(actionable).length};
}
function Personal({p}:{p:Props}) {
  const {auth,teacher}=p;
  const data=useProfileData(auth,teacher);
  return <div className="pcf-overview">
    <Header p={p} title="个人中心">
      {!teacher && <button className="pcf-library" onClick={()=>p.go({page:'materials',library:'school'})}><Folder/>资料库</button>}
      <button aria-label="打开设置" onClick={()=>p.move('settings')}><SlidersHorizontal/>设置</button>
    </Header>
    <PersonalBoard p={p} data={data} studio={p.appearance.theme==='studio'}/>
  </div>;
}
function count(n:number|undefined,unit:string) {return n==null?undefined:n+' '+unit;}
type BoardProps = Pick<Props,'move'|'preview'|'go'|'teacher'|'user'|'selectedId'|'selectGroup'> & {auth:Pick<Controls,'notify'>};
export function PreviewCard({user,studio}:{user:User;studio:boolean}) {
  const noop=()=>{};
  const p={user,teacher:user.active?.role==='teacher',auth:{notify:noop},move:noop,go:noop,preview:noop};
  return <div className="pcf pcf-mini-shell"><div className="pcf-overview">
    <div className="pcf-mini-title">个人中心<small>设置</small></div>
    <PersonalBoard p={p} studio={studio}/>
  </div></div>;
}
function PersonalBoard({p,data,studio}:{p:BoardProps;data?:ReturnType<typeof useProfileData>;studio:boolean}) {
  const {user,teacher,auth,move,go}=p;
  const visit=useLinks(p);
  const catalog=data?.catalog;
  const groups=catalog?.items.filter(item=>item.status==='approved')??[];
  const first=groups.find(g=>g.id===p.selectedId)??groups[0];
  const grade=()=>go({page:'ledger'});
  const courses=()=>go({page:'courses',initialGroup:first?.id});
  const items:Shortcut[]=[
    [BookOpen,'我的课程',courses,count(teacher?catalog?.offerings:catalog?.total,'门')],
    [Folder,teacher?'我的资料':'课程资料',()=>go(teacher?{page:'materials',library:'personal'}:first?{page:'materials',library:'course',groupId:first.id}:{page:'materials',library:'school'})],
    [ClipboardCheck,teacher?'作业与批阅':'我的作业',()=>go(teacher?{page:'reviews'}:{page:'papers',paperAll:true})],
    [History,teacher?'课堂复盘':'往期小结',()=>go({page:'history'}),count(data?.lessons,'讲')],
    ...(teacher?[
      [ChartNoAxesCombined,'班级数据',()=>go({page:'ledger',groupId:first?.id}),count(catalog?.total,'个班级')],
      [UsersRound,'班级成员',()=>first?go({page:'roster',groupId:first.id}):courses(),count(catalog?.people,'人')],
    ] as Shortcut[]:[
      [ClipboardCheck,'已批改答卷',()=>go({page:'papers',paperStage:'graded'})],
      [ChartNoAxesCombined,'平时分与学情',grade],
    ] as Shortcut[]),
  ];
  const archive=teacher?'平时分台账':'我的学情档案';
  const highlight=<button className="pcf-highlight" aria-label={archive} onClick={grade}>
    {teacher?<ChartNoAxesCombined/>:<NotebookTabs/>}
    <span>{archive}<small>{teacher?(count(catalog?.people,'名学生')||'班级数据')+'  ·  成绩导出':'平时分  ·  知识掌握  ·  课堂记录'}</small></span>
    <ArrowUpRight/>
  </button>;
  const options:Shortcut[]=entries(teacher).map(([id,icon])=>[icon,pages[id]||'个性化',()=>visit(id),
    id==='appearance'?(studio?'光序':'晴日'):id==='goal'&&data?.goal!=null?'每日 '+data.goal+' 分钟':undefined]);
  const labelFor=(g:typeof groups[number])=>g.name+' · '+g.groupName+(teacher&&!g.groupName.endsWith('班')?' 班':'');
  const group=first?labelFor(first):user.active?.workspaceName;
  return <div className="pcf-board" data-studio={studio} data-staff={teacher}>
    <div className="pcf-hero">
      <i aria-hidden="true"/><div>
        <button className="pcf-name" title="个人资料" aria-label="个人资料" onClick={()=>move('personal')}>
          <strong>{user.name}</strong><span>{teacher?'教师':'学生'}</span></button>
        <button type="button" className="pcf-switch" aria-label="切换身份" onClick={()=>move('spaces')}><Repeat2/></button>
        <p title={group}>{first && groups.length>1 ? <select value={first.id} aria-label="当前教学班"
          onChange={e=>p.selectGroup?.(e.target.value)}>
          {groups.map(g=><option key={g.id} value={g.id}>{labelFor(g)}</option>)}
        </select>:group}</p>{copy(user,auth.notify)}
      </div>
    </div>
    <section>
      <div className="pcf-label"><h2>{teacher?'教学空间':'学习空间'}</h2>
        {!!data?.pending && <button onClick={()=>go(teacher?{page:'reviews'}:{page:'papers',paperStage:'pending'})}>
          <ClipboardCheck/>{teacher?data.pending+' 份答卷待过目':'待提交作业'}<ChevronRight/></button>}</div>
      {!studio && highlight}
      <div className="pcf-jumps">{items.map(row)}</div>
      {!studio && <div className="pcf-last">{row(options[1])}</div>}
    </section>
    <section>
      <div className="pcf-label"><h2>{studio?'个人偏好':'设置'}</h2>
        <button aria-label="全部设置" onClick={()=>move('settings')}>{studio?'全部设置':'查看全部'}<ChevronRight/></button></div>
      {studio && highlight}
      {(studio?[0,1,4,2,3]:[0,4,2,3,5,6,7]).map(i=>row(options[i]))}
    </section>
    {!!data?.errors.length && <button className="mat-link" onClick={()=>data.errors.forEach(e=>e.reload())}>部分统计加载失败，重试</button>}
  </div>;
}
function Overview({p}:{p:Props}) {
  const {auth,user,teacher,appearance}=p;
  const {data}=useSettings(auth);
  const {data:grade}=useAcademic<GradePreference>(auth,'/grades/preferences',{});
  const notices=!data?undefined:!(data.message||data.lesson||data.task)?'已关闭':
    data.quietMode==='lesson-only'?'仅保留课堂':data.quietMode==='schedule'?
      timeText(data.quietStart)+' – '+timeText(data.quietEnd):'已开启';
  const visit=useLinks(p);
  const list=entries(teacher).map(([id,icon])=>row([icon,pages[id],()=>visit(id),
    id==='notices'?notices:
      id==='about'?(trialVersion?'v'+trialVersion:'联网体验版'):
      id==='rules' && grade?(grade.assist?'初审已开启':'初审已关闭'):
      id==='goal' && grade?'每日 '+grade.studyMinutes+' 分钟':
      id==='reading' && data?({compact:'紧凑',standard:'标准',comfortable:'舒适'})[data.density]:undefined]));
  const canSwitch=user.members.some(m=>m.workspaceId===user.active?.workspaceId && m.role===(teacher?'student':'teacher'));
  return <div className="pcf-overview pc-settings">
    <Header p={p} title="设置">
      <button aria-label="切换身份" onClick={()=>p.move('spaces')}><Repeat2/>{canSwitch?(teacher?'切换至学生端':'切换至教师端'):'切换身份'}</button>
    </Header>
    <button className="pcf-owner" aria-label="个人中心" onClick={p.profile}>
      {avatar(user)}<span><strong>{user.name}</strong><Subject {...{user,teacher}}/></span>个人中心<ChevronRight/>
    </button>
    <div className="pcf-cols">
      <section><h2>个性化</h2>
        <button aria-label="个性化" className="pcf-skin" onClick={p.preview}>
          <span><small>当前外观</small>{appearance.label}</span><i/><ChevronRight/></button>
        {list.slice(1,4)}</section>
      <section><h2>账号</h2>{list.slice(4,6)}<h2>支持</h2>{list.slice(6)}</section>
    </div>
  </div>;
}

export function DesktopPreferences(p:Props) {
  const {page,auth,teacher,user,back,go,move,profile,done}=p;
  const route=p.route??{page:'preferences' as const};
  const tab=page==='preferences'?(route.preferenceTab||'reading'):page;
  const id=tab==='permissions'?'privacy':tab;
  const root=parents[id]||id;
  const visit=useLinks(p);
  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{
      if(document.querySelector('.pcf [data-paper-leave]')){e.preventDefault();e.returnValue=true;}
    };
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[]);
  const editor=['notices','quiet','reading','device',teacher?'rules':'goal'].includes(id);
  const props={user,auth,go,back,route:{...route,preferenceTab:id},theme:p.appearance.theme,desk:true};
  function content():ReactNode {
    if (id==='personal') return <Identity p={p}/>;
    if (editor) return <DesktopPreferenceEditor {...props} initialGroup={p.selectedId}/>;
    if (id==='about'||id==='terms'||id==='features'||id==='changelog') return <DesktopSupport page={id} move={move} back={back}/>;
    if (root==='security'||root==='privacy') return <DesktopSecurity {...{auth,user,go,move,profile,done,back}} page={id==='sessions'?'devices':id}/>;
    return <Preferences {...props}/>;
  }
  return <div className="pcf" data-view={id}>
    {page==='home'?<Personal p={p}/>:page==='settings'?<Overview p={p}/>:<>
      <Header p={p} title={pages[id]||'通用设置'} parent={parents[id]?pages[root]:id==='personal'?'个人中心':'设置'}/>
      <div className="pcf-layout">
        <div className="pcf-menu" role="navigation" aria-label="设置分类">
          <button className="pcf-id" aria-label="个人资料" onClick={()=>move('personal')}>
            {avatar(user)}<span><strong>{user.name}</strong><Subject {...{user,teacher}}/></span>
          </button>
          {entries(teacher).map(([key,Icon])=><button key={key} aria-label={key==='privacy'?'隐私与协议':pages[key]||'个性化'}
            aria-current={key===root?'page':undefined} onClick={()=>{if(key!==id)visit(key);}}>
            <Icon/>{pages[key]||'个性化'}</button>)}
        </div>
        <div key={id} className="pcf-body" data-editor={editor}>{content()}</div>
      </div>
    </>}
  </div>;
}
