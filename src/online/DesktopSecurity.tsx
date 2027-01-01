import {
  ChartPie, ChevronRight, HardDrive, KeyRound, MonitorSmartphone, Repeat2, ShieldCheck,
  Smartphone, UserRoundMinus, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { Controls, User } from './auth';
import type { Navigate } from './study';
import { Devices, SecurityForm } from './Security';
import { Permissions } from './MobilePreferences';
import { Privacy, privacySections } from './Privacy';
import './desktop-security.css';

type Props = {
  auth:Controls; user:User; page:string; go:Navigate;
  move:(next:'devices'|'bind'|'password'|'remove'|'spaces')=>void;
  back:()=>void; profile:()=>void; done:(message:string)=>void;
};

function link(Icon:LucideIcon,label:string,open:()=>void,detail?:string,disabled=false) {
  return <button type="button" className="pcsecure-row" aria-label={label} onClick={open} disabled={disabled}>
    <Icon/><span>{label}</span>{detail && <small>{detail}</small>}<ChevronRight/>
  </button>;
}

function Identity({user}:{user:User}) {
  const member=user.active;
  const role=member?.role==='teacher'?'教师':member?.role==='student'?'学生':'学校管理员';
  const code=member?.role==='teacher'?'工号':member?.role==='student'?'学号':'编号';
  return <>
    <b className="pcsecure-avatar" aria-hidden="true">{Array.from(user.name.trim())[0] || '铃'}</b>
    <span><strong>{user.name}</strong>
      <small>{member ? role+'　·　'+(member.number ? code+' '+member.number : member.workspaceName) : user.account || user.phone}</small>
    </span>
  </>;
}

// PC 7-39 / 7-55. Keep the displayed policy in sync with the consent sheet.
function Policy({go}:{go:Navigate}) {
  const section=(Icon:LucideIcon,title:string,lines:string[])=><section>
    <Icon/><div><h3>{title}</h3>{lines.map(line=><p key={line}>{line}</p>)}</div>
  </section>;
  return <article className="pcsecure-policy">
    <h2>铃后隐私保护承诺</h2>
    {section(UsersRound,'教学与学情',[privacySections[1],privacySections[3]])}
    {section(ShieldCheck,'账号与安全',[privacySections[0]])}
    {section(HardDrive,'小铃与数据',[privacySections[2],privacySections[4]])}
    {link(HardDrive,'存储空间',()=>go({page:'preferences',preferenceTab:'device'}))}
    {link(MonitorSmartphone,'登录设备管理',()=>go({page:'preferences',preferenceTab:'sessions'}))}
  </article>;
}

export function DesktopSecurity({auth,user,page,go,back,move,profile,done}:Props) {
  if(page==='policy') return <div className="pcsecure"><Policy go={go}/></div>;
  if(page==='privacy') return <div className="pcsecure pcsecure-privacy">
    <Privacy auth={auth} user={user} desktop={(toggle,current,saving)=><div>
      <h2>设备权限<span className="pcsecure-tag">浏览器管理</span></h2>
      <Permissions/>
      <h2>学情与数据</h2>
      {['student','teacher'].includes(user.active?.role ?? '') &&
        <label className="pcsecure-row"><ChartPie/><span>课堂学情实时同步</span>{toggle}</label>}
      {current && link(ShieldCheck,'隐私政策摘要',()=>go({page:'preferences',preferenceTab:'policy'}),undefined,saving)}
      <div className="pcsecure-actions">
        <button type="button" className="primary" onClick={back} disabled={saving}>完成</button>
      </div>
    </div>}/>
  </div>;
  if(page==='devices') return <div className="pcsecure"><Devices auth={auth} desktop/></div>;
  if(page==='bind' || page==='password' || page==='remove') return <section className="pcsecure pcsecure-form">
    <div className="pcsecure-byline"><Identity user={user}/></div>
    <h2>{page==='bind'?'手机号':page==='remove'?'申请注销':user.hasPassword?'修改登录密码':'设置登录密码'}</h2>
    <SecurityForm key={page} page={page} auth={auth} user={user} done={done} cancel={back}/>
  </section>;
  const other=user.active?.role==='teacher'?'student':'teacher';
  const alternate=user.members.some(m=>m.role===other);
  return <section className="pcsecure pcsecure-account">
    <button type="button" className="pcsecure-card" aria-label="个人中心" onClick={profile}>
      <Identity user={user}/><span>个人中心<ChevronRight/></span>
    </button>
    <h3>账号</h3>
    {link(Smartphone,'绑定手机',()=>move('bind'),user.phone || '未绑定')}
    {link(KeyRound,'修改登录密码',()=>move('password'),user.hasPassword?'已设置':'未设置')}
    <h3>设备与身份</h3>
    {link(MonitorSmartphone,'登录设备管理',()=>move('devices'),user.personal?'个人设备':'公共设备')}
    {link(Repeat2,'切换身份',()=>move('spaces'),alternate?(other==='student'?'学生端':'教师端'):undefined)}
    {link(UserRoundMinus,'申请注销',()=>move('remove'),user.deletionRequested?'已申请':undefined,user.deletionRequested)}
  </section>;
}
