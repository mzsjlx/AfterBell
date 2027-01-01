import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChartPie, ChevronDown, RefreshCw, ShieldCheck } from 'lucide-react';
import { Pending } from './StudyTools';
import { errorText, useAcademic, useMutation } from './study';
import type { Controls, User } from './auth';
import type { components } from './generated/api';

type Status=components['schemas']['PrivacyStatusDto'];
type Summary=components['schemas']['PrivateSummaryDto'];
const edition='trial-v2';
const path='/auth/privacy/';
const format=(value:string)=>new Intl.DateTimeFormat('zh-CN',{
  year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',
}).format(new Date(value));

export const privacySections = [
  '账号与安全。登录会使用账号、绑定手机号、密码或验证码的验证信息、登录设备与会话、时间、来源限流标识和同意版本。扫码登录还需要手机确认。你可以在「账号与安全」管理设备、绑定手机或申请注销。',
  '教学服务。按身份与课程权限处理姓名、学号或工号、班级、课表、签到、互动、资料、作答与附件、批阅和成绩。消息、研学、偏好、反馈及小铃记录会随所用功能保存。接收人和获授权的教学人员可查看与其相关的内容。',
  '小铃默认采用本地模板。若空间获准启用外部模型，提问、个人偏好和选定来源的必要文本可能交给模型提供方。请先核对生成方式。你可以在小铃工作台删除个人记忆。',
  '学情同步默认关闭。开启后仅在隐私页为本人统计可访问的课次数。撤回后停止统计，保留选择时间和版本。课程教学记录不受这个开关影响。',
  '体验数据保存在试用环境，清理前会保留，备份另行管理。更正、删除或查阅可通过「帮助与反馈」或试用负责人申请，申请需经处理。当前仅用于虚构数据演练。',
];

function PrivacySummary({mobile,links}:{mobile?:boolean;links?:ReactNode}) {
  return <details className="pf-faq">
      <summary>{mobile && <ShieldCheck size={20}/>}隐私政策摘要 <ChevronDown size={16} /></summary>
      {privacySections.map(line=><p key={line}>{line}</p>)}
      {links}
    </details>;
}

// Both the login notice and the account page show this exact edition.
export function TrialNotice({mobile=false,expandTerms=false}:{mobile?:boolean;expandTerms?:boolean}) {
  return <div className="privacy-edition">
    <p>体验须知 · {edition} · 2026 年 12 月 27 日生效</p>
    <p>仅限虚构身份和测试号码。请勿上传真实师生资料。下列两份摘要与本须知一并确认。</p>
    {!mobile && <PrivacySummary/>}
    <details className="pf-faq" open={expandTerms || undefined}>
      <summary>服务协议摘要 <ChevronDown size={16} /></summary>
      <p>仅在本人获授权的空间和班级中使用。请保护账号及验证码，核对扫码设备，只上传有权使用的材料，不代签到、代答题或传播他人的教学记录。</p>
      <p>小铃生成内容供参考。教师须核对题目、收件人和范围，再确认发放。试用可能暂停或重置，请另行保管重要资料。</p>
      <p>公共设备闲置 15 分钟或登录满 8 小时后需重新验证。只在个人设备选择个人模式。停止使用时，请主动退出登录。</p>
    </details>
  </div>;
}

function LiveSummary({auth,role,revision,refresh}:{
  auth:Controls;role:'student'|'teacher';revision:number;refresh:()=>void;
}) {
  const [stats,update]=useState<Summary>();
  const [error,fail]=useState('');
  const current=useRef(auth.academic);
  current.current=auth.academic;
  useEffect(()=>{
    let timer:number|undefined;
    let request:AbortController|undefined;
    function stop() {
      window.clearTimeout(timer);
      request?.abort();
    }
    async function read() {
      stop();
      if (document.hidden) { update(undefined); return; }
      const controller=new AbortController();
      request=controller;
      try {
        const value=await current.current<Summary>(path+'summary',{role,revision},controller.signal);
        if (controller.signal.aborted) return;
        update(value);
        fail('');
        timer=window.setTimeout(read,15000);
      } catch (e) {
        if (controller.signal.aborted) return;
        update(undefined);
        // Re-check the choice once on a stale or revoked snapshot.
        if (e instanceof Error && 'status' in e && (e.status===409 || e.status===403)) refresh();
        else fail(errorText(e));
      }
    }
    void read();
    document.addEventListener('visibilitychange',read);
    return ()=>{stop();document.removeEventListener('visibilitychange',read);};
  },[role,revision,refresh]);
  if (error) return <p role="alert">{error} <button className="mat-link" onClick={refresh}>重新读取</button></p>;
  return stats?<div className="pf-event">
    <strong>{role==='student'?'本人已到':'本人已下课'} {stats.completed} / {stats.lessons} 次</strong>
    <small>最近同步 · {format(stats.asOf)}</small>
  </div>:<small role="status">正在同步…</small>;
}

export function Privacy({auth,user,permissions,links,desktop}:{
  auth:Controls;user:User;permissions?:ReactNode;links?:ReactNode;
  desktop?:(toggle:ReactNode,current:boolean,saving:boolean)=>ReactNode;
}) {
  const [offset,page]=useState(0);
  const state=useAcademic<Status>(auth,path+'status',{offset});
  const {write,saving}=useMutation(auth);
  const [error,fail]=useState('');
  const {data,reload}=state;
  const role=user.active?.role;
  if (!data) return <Pending {...state}/>;
  const change=(enabled:boolean)=>{
    fail('');
    write<Status>(path+'choice',{enabled,role,version:data.version,revision:data.revision},current=>{
      page(0);reload();
      auth.notify(current.enabled?'学情同步已开启':'学情同步已关闭');
    },e=>fail(errorText(e)));
  };
  const toggle = <input type="checkbox" aria-label="学情同步" checked={data.enabled}
    disabled={saving || !data.enabled && (!data.available || data.version!==edition)}
    onChange={event=>change(event.target.checked)}/>;
  return <section className="pf-stack">
    {desktop?.(toggle,data.version===edition,saving)}
    {permissions && <div className="pf-permissions">
      {permissions}
      <h2>学情与数据</h2>
      <section className="acc-group">
        <label className="acc-row">
          <span className="acc-icon"><ChartPie size={20}/></span>
          <span className="acc-row-copy">课堂学情实时同步</span>
          <span className="acc-toggle" aria-checked={data.enabled}>{toggle}<span/></span>
        </label>
        {data.version===edition && <PrivacySummary mobile links={links}/>}
      </section>
    </div>}
    <div className="pf-line">
      <h2>{permissions || desktop?'同步范围':'隐私与协议'}</h2>
      <button className="mat-link" disabled={saving} onClick={()=>{fail('');reload();}}><RefreshCw size={15}/>重新读取</button>
    </div>
    {(role==='student'||role==='teacher') && <>
      <section className="pf-panel">
        {!permissions && !desktop && <label className="pf-toggle">课堂学情同步{toggle}</label>}
        <small>{user.active?.workspaceName} · {role==='student'?'学生':'教师'} · 仅本人可见</small>
        <p>开启后，在此页每 15 秒更新{role==='student'?'本人签到':'本人授课'}与总课次数。关闭即撤回，不影响签到、作业和成绩记录。</p>
        {(!data.available || data.version!==edition) && <small>请使用最新版重新登录并确认体验须知后再开启。</small>}
        {data.enabled && !saving && !error && <LiveSummary role={role} auth={auth} revision={data.revision} refresh={reload}/>}
        {error && <p className="mat-error" role="alert">{error} 请重新读取以核对服务器上的选择。</p>}
      </section>
      <h2>同步选择记录</h2>
      <section className="pf-panel">
        {!data.history.length && <small>暂无选择记录 · 默认关闭</small>}
        {data.history.map(item=><div key={item.revision} className="pf-event">
          <strong>{item.enabled?'同意同步':'撤回同步'} · {item.version}</strong>
          <small>{format(item.createdAt)}</small>
        </div>)}
        {(offset>0 || data.more) && <div className="mat-actions">
          <button className="mat-link" disabled={saving || !offset} onClick={()=>page(offset-10)}>上一页</button>
          <button className="mat-link" disabled={saving || !data.more} onClick={()=>page(offset+10)}>下一页</button>
        </div>}
      </section>
    </>}
    <h2>已确认的版本</h2>
    <section className="pf-panel">
      {data.accepted.map(item=><div key={item.version} className="pf-event">
        <strong>{item.version===edition?'隐私政策与服务协议':'体验须知'} · {item.version}</strong>
        <small>{format(item.createdAt)}</small>
      </div>)}
      {!data.accepted.length && <small>暂无记录</small>}
    </section>
    <section className="pf-panel">
      {data.version===edition?<TrialNotice mobile={!!permissions || !!desktop}/>:<p>生效版本已更新，请刷新应用。</p>}
    </section>
  </section>;
}
