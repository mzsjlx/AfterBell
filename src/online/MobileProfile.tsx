import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight, Bell, BookOpen, ChartNoAxesCombined, ChartPie, ChevronRight, CircleHelp,
  ClipboardCheck, Copy, FileText, FlaskConical, FolderOpen, GraduationCap, Headphones, Info, KeyRound,
  History, MessageCircle, NotebookPen, PanelsTopLeft, Lock, MonitorSmartphone, NotepadText, Repeat2, Settings2, Shield, ShieldCheck, Sliders, Smartphone,
  SwatchBook, Target, UserCheck, UserRoundMinus, UsersRound, type LucideIcon,
} from 'lucide-react';
import { AndroidTrialInfo, trialVersion } from './AndroidTrial';
import { actionable } from './MobileFeed';
import { TrialNotice } from './Privacy';
import { useSettings } from './preference-device';
import { useAcademic, type Catalog, type Navigate } from './study';
import type { User, Controls, Member } from './auth';
import type { Appearance } from './Appearance';
import type { LessonList } from './lesson';
import type { StudentTasks } from './paper-api';
import type { GradePreference } from './grade-api';
import type { components } from './generated/api';
import type { CourseChoice } from './MobileStart';
import './mobile-profile.css';

type ProfilePage = 'features'|'changelog'|'terms'|'personal'|'settings'|'about'|'spaces'|'security'|'bind'|'password'|'devices'|'remove';
type Props = {
  user:User; member:Member; auth:Controls; appearance:Appearance; choice:CourseChoice;
  move:(target:ProfilePage)=>void; go:Navigate; theme:()=>void; logout:ReactNode;
};
type Link = { icon:LucideIcon; label:string; open:()=>void; value?:string; disabled?:boolean };
function Row({icon:Icon,label,open,value,disabled}:Link) {
  return <button type="button" className="acc-row" aria-label={label} disabled={disabled} onClick={open}>
    <Icon size={21}/><span className="acc-row-copy">{label}</span>
    {value && <span className="acc-value">{value}</span>}<ChevronRight size={17} className="acc-arrow"/>
  </button>;
}

function NumberCopy({auth,member}:Pick<Props,'auth'|'member'>) {
  return <button type="button" aria-label="复制编号" onClick={async()=>{
    try {await navigator.clipboard.writeText(member.number);auth.notify('编号已复制');}
    catch {auth.notify('请长按编号手动复制');}
  }}><Copy size={13}/></button>;
}

function Avatar({name}: {name:string}) {
  return <span className="mp-avatar" aria-hidden="true">{Array.from(name.trim())[0] || '铃'}</span>;
}

function Mine({props}:{props:Props}) {
  const {user,member,auth,appearance,move,choice,go,theme,logout}=props;
  const teacher=member.role==='teacher', studio=appearance.theme==='studio';
  const role=<span className="campus-role"><GraduationCap size={17}/>{teacher?'教师':'学生'}</span>;
  // Same filters as the destination lists. Never infer unique course or student counts from a single page.
  const catalog=useAcademic<Catalog>(auth,'catalog',{limit:1,...(teacher && {agenda:true})});
  const schedule=useAcademic<Catalog>(auth,'schedule',{offset:choice.offset,limit:100});
  const group=schedule.data?.items.find(g=>g.id===choice.id && g.status==='approved') ??
    schedule.data?.items.find(g=>g.status==='approved');
  const history=useAcademic<LessonList>(auth,'/lessons/list',{history:true,limit:1,...(teacher?{teaching:true}:{journal:true})});
  const tasks=useAcademic<StudentTasks>(auth,'/papers/tasks',{},!teacher);
  const grades=useAcademic<components['schemas']['SummaryDto']>(auth,'/grades/summary',{},teacher);
  const courses=()=>go({page:'courses',initialGroup:choice.id});
  const journal=()=>go({page:'history'});
  const ledger=()=>go({page:'ledger'});
  const reviews=()=>go({page:'reviews'});
  const pending=teacher?grades.data?.pending:tasks.data?.items.filter(actionable).length;
  const stats:(readonly [string,number|undefined,()=>void])[]=[
    ['我的课程',teacher?catalog.data?.offerings:catalog.data?.total,courses],
    ...(teacher ? [
      ['我的资料',grades.data?.personalMaterials,()=>go({page:'materials',library:'personal'})] as const,
      ['课堂复盘',history.data?.total,journal] as const,
    ] : [
      ['往期小结',history.data?.total,journal] as const,
      ['我的作业',tasks.data?.items.length,()=>go({page:'papers',paperAll:true})] as const,
    ]),
  ];
  const shortcuts:Link[]=teacher?[
    {icon:ClipboardCheck,label:'作业与批阅',open:reviews},
    {icon:ChartNoAxesCombined,label:'班级数据',open:()=>go({page:'ledger',groupId:group?.id})},
    {icon:UsersRound,label:'班级成员',open:()=>group?go({page:'roster',groupId:group.id}):courses()},
  ]:[
    {icon:FolderOpen,label:'课程资料',open:()=>group?go({page:'materials',library:'course',groupId:group.id}):courses()},
    {icon:NotepadText,label:'已批改答卷',open:()=>go({page:'papers',paperStage:'graded'})},
    {icon:ChartNoAxesCombined,label:'平时分与学情',open:ledger},
  ];
  const preference=(preferenceTab?:string)=>()=>go({page:'preferences',preferenceTab});
  const links:Link[]=[
    {icon:SwatchBook,label:'个性化',value:appearance.label,open:theme},
    {icon:Shield,label:'账号与安全',open:()=>move('security')},
    {icon:Bell,label:'消息通知',open:preference('notices')},
    {icon:Sliders,label:'通用设置',open:preference()},
    {icon:Lock,label:'隐私与权限',open:preference('privacy')},
    {icon:CircleHelp,label:'帮助与反馈',open:preference('help')},
    {icon:Info,label:'关于铃后',open:()=>move('about')},
  ];
  if (pending) links.unshift({icon:ClipboardCheck,label:teacher?pending+' 份答卷待过目':'待提交作业',
    open:teacher?reviews:()=>go({page:'papers',paperStage:'pending'})});
  const failed=[catalog,schedule,history,tasks,grades].filter(r=>r.error);
  return <div className="campus-page">
    <div className="campus-wrap">
      <div className="campus-top"><h1>我的</h1>
        <button type="button" aria-label="设置" onClick={()=>move('settings')}><Settings2 size={22}/></button>
      </div>
      <div className={'campus-pass'+(teacher?' warm':'')}>
        <div className="campus-id">
          <button type="button" aria-label="个人资料" className="mp-pass-link" onClick={()=>move('personal')}><Avatar name={user.name}/></button>
          <div>
            <b>{user.name}{studio && role}</b>
            <span>{group ? teacher?group.name+' · 教师':group.groupName : member.workspaceName}</span>
            {member.number && <div><span>{teacher?'工号':'学号'} {member.number}</span><NumberCopy {...{auth,member}}/></div>}
          </div>
          {!studio && role}
        </div>
        <div className="campus-stats">
          {stats.map(([label,count,open],i)=><button key={label} type="button" onClick={open}
            aria-label={i?label:'查看全部课程'} aria-description={count==null?undefined:String(count)}>
            <b>{count??'—'}</b>{label}</button>)}
        </div>
      </div>
      <button type="button" className="campus-report" aria-label={teacher?'平时分台账':'我的学情档案'} onClick={ledger}>
        <div><b>{teacher?'平时分台账':'我的学情档案'}</b>
          <span>{teacher?(catalog.data?.people==null?'':catalog.data.people+' 名学生 · ')+'成绩导出':'平时分 · 知识掌握 · 课堂记录'}</span></div>
        <div className="letter-pet pose-medal"/><i><ArrowUpRight size={18}/></i>
      </button>
      <section className="campus-links">
        {shortcuts.map(({icon:Icon,label,open})=><button type="button" key={label} onClick={open}><Icon/>{label}</button>)}
      </section>
      {!!failed.length && <button type="button" className="acc-link" onClick={()=>failed.forEach(r=>r.reload())}>部分数据未加载，点击重试</button>}
      <section className="campus-services">
        {links.map(({icon:Icon,label,open,value})=><button key={label} type="button" aria-label={label} onClick={open}>
          <Icon size={19}/>{label}{value && <small>{value}</small>}<ChevronRight size={16}/>
        </button>)}
      </section>
      <h2 className="mp-space">{member.workspaceName} · {teacher?'教师':'学生'}</h2>
      <section className="campus-services">
        <Row label="切换身份" icon={Repeat2} open={()=>move('spaces')}/>
        <Row label="切换外观" icon={SwatchBook} open={()=>appearance.choose(studio?'sunny':'studio')}/>
        <Row label="实验与研学" icon={FlaskConical} open={()=>go({page:'research'})}/>
        <AndroidTrialInfo account/>
      </section>
      <div className="mobile-logout">{logout}</div>
    </div>
  </div>;
}

function SwitchSpace({user,member,move}:Props) {
  const other=member.role==='teacher'?'student':'teacher';
  const dual=user.members.some(m=>m.role===other && m.workspaceId===member.workspaceId);
  return <Row icon={Repeat2} label="切换身份" value={dual?(other==='teacher'?'教师端':'学生端'):undefined} open={()=>move('spaces')}/>;
}

function Settings(props:Props) {
  const {member,user,appearance,auth,go,move,theme}=props;
  const teacher=member.role==='teacher';
  const {data}=useSettings(auth);
  const {data:grade}=useAcademic<GradePreference>(auth,'/grades/preferences',{},!teacher);
  const pref=(preferenceTab?:string)=>()=>go({page:'preferences',preferenceTab});
  return <>
    <button type="button" aria-label="账号与安全" className="acc-identity" onClick={()=>move('security')}>
      <ShieldCheck size={26}/><div><span>{user.name} · {teacher?'教师':'学生'}</span>
        <strong>账号与安全</strong><small>{user.phone || '未绑定手机'}</small></div><ChevronRight size={19}/>
    </button>
    <div className="acc-group"><SwitchSpace {...props}/></div>
    <h2>使用偏好</h2>
    <section className="acc-group">
      <Row icon={SwatchBook} label="个性化" value={appearance.label} open={theme}/>
      <Row icon={Bell} label="消息通知" value={data && (data.message||data.lesson||data.task?'已开启':'已关闭')} open={pref('notices')}/>
      <Row icon={Sliders} label="通用设置" value={data && ({compact:'紧凑',standard:'标准',comfortable:'舒适'})[data.density]} open={pref()}/>
      {teacher?<Row icon={ChartPie} label="评分权重与助教规则" open={pref('rules')}/>:
        <Row icon={Target} label="学习目标与偏好" value={grade && '每日 '+grade.studyMinutes+' 分钟'} open={pref('goal')}/>}
      <Row icon={Lock} label="隐私与权限" open={pref('privacy')}/>
    </section>
    <h2>支持</h2>
    <section className="acc-group">
      <Row icon={Headphones} label="帮助与反馈" open={pref('help')}/>
      <Row icon={Info} label="关于铃后" value={trialVersion && 'v'+trialVersion} open={()=>move('about')}/>
    </section>
  </>;
}

function Safety(props:Props) {
  const {member,user,auth,move}=props;
  const [count,setCount]=useState<number>();
  useEffect(()=>{
    const controller=new AbortController();
    auth.loadDevices(list=>setCount(list.length),controller.signal);
    return ()=>controller.abort();
  },[]);
  return <>
    <section className="acc-pass">
      <div><UserCheck size={18}/>当前身份 · {member.role==='teacher'?'教师':'学生'}</div>
      <strong>{user.name}</strong>
      <span>{member.number?(member.role==='teacher'?'工号':'学号')+'　'+member.number:user.account || user.phone}</span>
      <i className="letter-pet pose-medal"/>
    </section>
    <h2>登录方式</h2>
    <section className="acc-group">
      <Row icon={Smartphone} label="绑定手机" value={user.phone || '未绑定'} open={()=>move('bind')}/>
      <Row icon={KeyRound} label="修改登录密码" value={!user.hasPassword?'未设置':undefined} open={()=>move('password')}/>
    </section>
    <h2>登录管理</h2>
    <section className="acc-group">
      <Row icon={MonitorSmartphone} label="登录设备管理" value={count?count+' 台设备':undefined} open={()=>move('devices')}/>
      <SwitchSpace {...props}/>
    </section>
    <section className="acc-group mp-more">
      <Row icon={UserRoundMinus} label="申请注销" disabled={user.deletionRequested}
        value={user.deletionRequested?'已申请':undefined} open={()=>move('remove')}/>
    </section>
  </>;
}

export function MobileProfile({page,...props}:Props & {page:'home'|'settings'|'personal'|'security'|'about'|'features'|'changelog'|'terms'}) {
  const {user,member,auth,move}=props;
  const teacher=member.role==='teacher';
  if(page==='home') return <Mine props={props}/>;
  if(page==='settings') return <Settings {...props}/>;
  if(page==='security') return <Safety {...props}/>;
  if(page==='features') return <>
    <div className="acc-prose-title"><PanelsTopLeft size={27}/><h3>一堂课的前后</h3></div>
    <section className="acc-chapter"><span><BookOpen/></span><div><h3>课前 · 备好资料</h3>
      <p>老师整理课件与讲义，同学们从课程书架预习。遇到问题，可以带着课程内容问小铃。</p></div></section>
    <section className="acc-chapter"><span><MessageCircle/></span><div><h3>课中 · 自由交流</h3>
      <p>用课堂口令签到，参与抢答。老师发起快问，同学们在快答里写下自己的思路。</p></div></section>
    <section className="acc-chapter"><span><NotebookPen/></span><div><h3>课后 · 温故知新</h3>
      <p>回看课堂小结，完成巩固练习。老师可以复核答卷、查看班级表现和导出成绩。</p></div></section>
  </>;
  if(page==='changelog') return <div className="acc-timeline">
    {trialVersion==='0.12.5' && <article><strong>安卓内测 v0.12.5<time>2026.12</time></strong><h3>晴日与光序</h3>
      <ul><li>课堂签到、教师快问与学生快答</li><li>取消选文件后保留上传页</li><li>作业、批阅、消息与小铃</li></ul></article>}
    <article><strong>联网体验版<time>2026.12</time></strong><h3>我的与设置</h3>
      <ul><li>个人资料、我的课程和学习记录</li><li>晴日与光序个性化预览</li><li>通知、隐私和设备管理</li></ul></article>
    <article><strong>安卓内测 v0.12.3<time>2026.12</time></strong><h3>首页与课程空间</h3>
      <ul><li>师生首页与课程切换</li><li>双主题导航和系统返回</li></ul></article>
  </div>;
  if(page==='terms') return <>
    <div className="acc-prose-title"><FileText size={27}/><h3>用户服务协议摘要</h3></div>
    <TrialNotice mobile expandTerms/>
  </>;
  if(page==='about') return <>
    <div className="acc-about"><i className="letter-pet"/><strong>铃后</strong><div>AFTERBELL</div>
      <small>{trialVersion?'Version '+trialVersion:'联网体验版'}</small></div>
    <section className="acc-group">
      <Row icon={PanelsTopLeft} label="功能介绍" open={()=>move('features')}/>
      <Row icon={History} label="版本更新日志" open={()=>move('changelog')}/>
      <Row icon={FileText} label="用户服务协议" open={()=>move('terms')}/>
      <Row icon={ArrowUpRight} label="检查新版本" value="内测版" open={()=>auth.notify('内测版暂未接入更新服务，请向测试负责人获取新版。')}/>
      <AndroidTrialInfo account/>
    </section>
  </>;
  return <>
    <div className="mp-person"><Avatar name={user.name}/><strong>{user.name}</strong>{teacher?'教师':'学生'}</div>
    <dl className="acc-group mp-fields">
      <div><dt>当前空间</dt><dd>{member.workspaceName}</dd></div>
      <div><dt>{teacher?'工号':'学号'}</dt><dd>{member.number || '未设置'}{member.number && <NumberCopy {...{member,auth}}/>}</dd></div>
      {user.account && <div><dt>登录账号</dt><dd>{user.account}</dd></div>}
      <div><dt>绑定手机</dt><dd>{user.phone || '未绑定'}</dd></div>
    </dl>
    <section className="acc-group mp-more">
      <Row icon={Shield} label="账号与安全" open={()=>move('security')}/>
      <SwitchSpace {...props}/>
    </section>
  </>;
}
