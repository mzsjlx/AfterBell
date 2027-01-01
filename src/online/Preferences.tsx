import { useEffect, useState } from 'react';
import { Bell, BookOpen, ChevronRight, Headphones, History, Inbox, MonitorSmartphone, ShieldCheck, Type, type LucideIcon } from 'lucide-react';
import { Privacy } from './Privacy';
import { Devices } from './Security';
import { errorText, timeText, useMutation, type Navigate, type Route } from './study';
import { Pending } from './StudyTools';
import type { Controls, User } from './auth';
import { applyAppearance, changed, staticAssets, useSettings, type Settings } from './preference-device';
import {
  FeedbackOption, MobileGeneral, MobileGradePreference, MobileNotices, MobileReading, PermissionEntry, Permissions, usePreferenceRecovery, useStaticCache,
} from './MobilePreferences';
import { Help, Feedback, Tickets } from './PreferencesSupport';

export { PreferenceEffects } from './preference-device';
export type PreferenceProps = {auth:Controls; user:User; route:Route; go:Navigate; back:()=>void; mobile?:boolean; desk?:boolean; theme?:string};
const names: Record<string,string> = {compact:'紧凑',standard:'标准',comfortable:'舒适'};

function Toggle({label,on,change}: {label:string;on:boolean;change:(on:boolean)=>void}) {
  return <label className="pf-toggle">
    {label}<input type="checkbox" checked={on} onChange={e=>change(e.target.checked)} />
  </label>;
}

function SettingsEditor({auth,settings,reading,reload,mobile,teacher}: {
  auth:Controls; settings:Settings; reading:boolean; reload:()=>void; mobile?:boolean; teacher:boolean;
}) {
  const [base,sync] = useState(settings);
  const [next,set] = useState(settings);
  const [error,report] = useState('');
  const {write,saving} = useMutation(auth);
  const recovery = usePreferenceRecovery(auth,'/community/preference-get',base,next,(latest,draft)=>{
    sync(latest);set(draft);applyAppearance(latest);
  });
  const dirty = JSON.stringify(next)!==JSON.stringify(base);
  const patch = (partial:Partial<Settings>) => set(previous=>({...previous,...partial}));
  const zones = new Set([next.timeZone, Intl.DateTimeFormat().resolvedOptions().timeZone, 'Asia/Shanghai','UTC',
    ...(Intl.supportedValuesOf?.('timeZone') ?? [])]);
  function clock(key:'quietStart'|'quietEnd', caption:string) {
    return <label className="mat-field">{caption}
      <input type="time" required aria-label={caption} value={timeText(next[key])} onChange={event=>{
        const raw = event.target.value;
        if (!raw) return;
        const [hour,minute] = raw.split(':').map(Number);
        patch({[key]:hour*60+minute});
      }} />
    </label>;
  }
  const times = <>
          <div className="pf-time">{clock('quietStart','开始时间')}{clock('quietEnd','结束时间')}</div>
          <label className="mat-field">时区
            <select aria-label="时区" value={next.timeZone} onChange={e=>patch({timeZone:e.target.value})}>
              {[...zones].map(zone=><option key={zone} value={zone}>{zone==='Asia/Shanghai' ? '北京时间 · ' : ''}{zone}</option>)}
            </select>
          </label>
          <small>{timeText(next.quietStart)} 至 {next.quietEnd<next.quietStart && '次日 '}{timeText(next.quietEnd)} 暂停提醒</small>
  </>;
  const stack = mobile ? 'pf-editor' : 'pf-stack';
  return <form className={stack} data-paper-leave={dirty ? '设置尚未保存，确定离开？' : undefined}
    onSubmit={event=>{
      event.preventDefault();
      if (!dirty || saving || recovery.loading || recovery.conflict) return;
      recovery.clear();
      if (next.quietStart===next.quietEnd) return report('开始和结束时间不能相同。');
      report('');
      const {feedbackEnabled, ...input} = next;
      write('/community/preference-save',input,()=>{
        window.dispatchEvent(new Event(changed));
        auth.notify('设置已保存');
      },mobile ? recovery.fail : e=>report(errorText(e)));
    }}>
    <fieldset className={stack} disabled={saving||recovery.loading}>
      {mobile ? reading ? <MobileReading {...{next,patch,names}}/> :
        <MobileNotices {...{next,patch,teacher}}>{times}</MobileNotices> :
        reading ? <>
        <h2>字号与间距</h2>
        <div className="pf-choice" role="group" aria-label="字号与间距">
          {Object.entries(names).map(([density,label])=>
            <button key={density} type="button" aria-pressed={density===next.density}
              onClick={()=>patch({density:density as Settings['density']})}>{label}</button>)}
        </div>
        <article className="pf-preview" data-size={next.density} data-warm={next.eyeCare}>
          <small>样文 · 阅读预览</small>
          <strong>一节课的收获</strong>
          <p>梳理笔记，写下今天学到的三个知识点。下次回看时，试着用自己的话解释一遍。</p>
        </article>
        <Toggle label="护眼阅读模式" on={next.eyeCare} change={eyeCare=>patch({eyeCare})} />
      </> : <>
        <h2>接收提醒</h2>
        <section className="pf-panel">
          <Toggle label="新消息提醒" on={next.message} change={message=>patch({message})} />
          <Toggle label="课堂提醒" on={next.lesson} change={lesson=>patch({lesson})} />
          <Toggle label="作业提醒" on={next.task} change={task=>patch({task})} />
        </section>
        <label className="mat-field">免打扰
          <select aria-label="免打扰" value={next.quietMode} onChange={e=>patch({quietMode:e.target.value as Settings['quietMode']})}>
            <option value="off">关闭</option><option value="schedule">定时免打扰</option>
            <option value="lesson-only">全天静音，仅保留课堂</option>
          </select>
        </label>
        {next.quietMode==='schedule' && times}
        <small>仅影响站内提醒，消息和未读记录会保留。</small>
      </>}
      {error && <div role="alert" className="mat-error">{error}
        <button type="button" className="mat-link" onClick={()=>{
          if (window.confirm('重新读取会放弃本次修改，确定继续？')) reload();
        }}>重新读取</button></div>}
      {recovery.panel}
      {!recovery.conflict && <button className={mobile?"acc-cta":"mat-action mat-primary"} disabled={!dirty || saving}>保存设置</button>}
    </fieldset>
  </form>;
}

function DeviceSettings({auth,user,mobile}:PreferenceProps) {
  const [permission,setPermission] = useState(()=>window.Notification?.permission);
  const {cache,setCache}=useStaticCache();
  const [clearing,clear] = useState(false);
  useEffect(()=>{
    const sync = ()=>setPermission(window.Notification?.permission);
    window.addEventListener('focus',sync);
    return ()=>{ window.removeEventListener('focus',sync); };
  },[]);
  const mb = cache && cache.bytes/1024/1024;
  const storage = <>
    {mobile ? <section className="acc-storage">
      <div className="acc-donut"><div>
        <small>界面缓存</small>
        <strong>{mb==null?'–':mb>0 && mb<.01?'<0.01':mb.toFixed(2)}</strong>MB
      </div></div>
    </section> : <h2>存储空间与缓存</h2>}
    <section className="pf-panel">
      <div className="pf-line"><strong>图片与字体</strong>
        <span>{cache===undefined?'读取中…':cache===null?'本机不可用':cache.count+' 项'+(mobile?'':' · '+(cache.bytes/1024/1024).toFixed(2)+' MB')}</span>
      </div>
      <small>只清理铃后的静态缓存，保留作业、聊天和待同步附件。</small>
      <button type="button" className={mobile?"acc-cta":"mat-action"} disabled={!cache?.count || clearing} onClick={async()=>{
        if (!cache) return;
        clear(true);
        try {
          const rest=await staticAssets(true);
          setCache(rest);
          auth.notify('已清理 '+Math.max(0,cache.count-rest.count)+' 项静态缓存');
        } catch { auth.notify('无法清理，请稍后重试。'); }
        finally { clear(false); }
      }}>{clearing?'清理中…':'清理静态缓存'}</button>
    </section>
  </>;
  return <div className="pf-stack">
    {mobile && storage}
    <h2>本设备</h2>
    <FeedbackOption {...{auth,user}} desktop={!mobile}/>
    <small>{user.personal?'仅保存到这台设备':'公共设备 · 退出后还原'} · 实际效果取决于系统支持</small>
    <h2>系统授权</h2>
    <section className="pf-panel">
      <div className="pf-line"><strong>浏览器通知</strong>
        <span>{permission==='granted'?'已允许':permission==='denied'?'已阻止':permission==='default'?'未询问':'不可用'}</span>
      </div>
      <small>由浏览器管理。当前仅提供站内提醒。</small>
      {permission==='default' && user.personal && <button type="button" className="mat-link" onClick={async()=>{
        try { setPermission(await Notification.requestPermission()); }
        catch { auth.notify('无法申请，请在浏览器设置中查看。'); }
      }}>申请通知权限</button>}
    </section>
    {!mobile && storage}
  </div>;
}

function MemberSettings(props: PreferenceProps) {
  const {auth,go,route,user} = props;
  const {data,error,reload} = useSettings(auth);
  if (!data) return <Pending error={error} reload={reload} />;
  const tab = route.preferenceTab;
  if (tab==='notices' || tab==='reading') return <SettingsEditor key={tab+data.revision}
    auth={auth} settings={data} mobile={props.mobile} teacher={user.active?.role==='teacher'} reading={tab==='reading'} reload={reload} />;
  if (tab==='help') return <Help {...props} enabled={data.feedbackEnabled} />;
  if (tab==='feedback' && data.feedbackEnabled) return <Feedback {...props} />;
  if (data.feedbackEnabled && (tab==='tickets' || tab==='queue' && user.active?.role==='admin'))
    return <Tickets key={[tab,route.kind,route.offset].join('/')} {...props} />;
  if (props.mobile) return <MobileGeneral {...props} data={data} density={names[data.density]} reload={reload}/>;
  function row(icon:LucideIcon,label:string,preferenceTab:string,detail?:string) {
    const Icon=icon;
    return <button type="button" className="pf-nav" aria-label={label} onClick={()=>go({page:'preferences',preferenceTab})}>
      <Icon size={19} />{label}<small>{detail}</small><ChevronRight size={17}/></button>;
  }
  return <>
    <h2>账号设置 · {user.active?.workspaceName}</h2>
    <div className="pf-panel">
      {row(Bell,'消息通知','notices',data.quietMode==='off'?'':data.quietMode==='schedule'?'定时免打扰':'全天静音')}
      {row(Type,'字号与阅读','reading',names[data.density])}
      {user.active?.role!=='admin' && <button type="button" className="pf-nav" onClick={()=>go({page:'ledger'})}>
        <BookOpen size={19}/>{user.active?.role==='teacher'?'教学偏好':'学习偏好'}<small/><ChevronRight size={17}/></button>}
    </div>
    <h2>通用设置</h2>
    <div className="pf-panel">
      {row(MonitorSmartphone,'设备与缓存','device')}
      {row(ShieldCheck,'隐私与协议','privacy')}
      {row(Headphones,'帮助与反馈','help')}
      {data.feedbackEnabled && row(History,'我的反馈','tickets')}
      {data.feedbackEnabled && user.active?.role==='admin' && row(Inbox,'反馈受理','queue')}
    </div>
  </>;
}

export function Preferences(props: PreferenceProps) {
  useEffect(()=>{
    function warn(event:BeforeUnloadEvent) {
      if (!document.querySelector('.pf-root [data-paper-leave]')) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[]);
  const {mobile,route,user}=props;
  const tab=route.preferenceTab;
  const panel = <div className="pf-root mat-body">
    {mobile && tab==='sessions'?<Devices auth={props.auth} mobile/>:
      mobile && tab==='permissions'?<Permissions/>:
      mobile && (tab==='goal' && user.active?.role==='student' || tab==='rules' && user.active?.role==='teacher')
        ? <MobileGradePreference {...props}/>:
      tab==='privacy'?<Privacy auth={props.auth} user={user}
        links={mobile && <div className="mat-actions">
          <button type="button" className="mat-link" onClick={()=>props.go({page:'preferences',preferenceTab:'device'})}>存储空间</button>
          <button type="button" className="mat-link" onClick={()=>props.go({page:'preferences',preferenceTab:'sessions'})}>登录设备管理</button>
        </div>}
        permissions={mobile && <PermissionEntry open={()=>props.go({page:'preferences',preferenceTab:'permissions'})}/>}/>:
      !props.user.active?<><button type="button" className="pf-nav" onClick={()=>props.go({page:'preferences',preferenceTab:'privacy'})}>
        <ShieldCheck size={19}/>隐私与协议<ChevronRight size={17}/></button><DeviceSettings {...props}/></>:
      tab==='device'?<DeviceSettings {...props}/>:<MemberSettings {...props}/>}
  </div>;
  if (!mobile) return panel;
  return <div className="mobile-appearance" data-theme={props.theme}>
    <div className="mobile-viewport pf-mobile"><div className="acc-root">
      {panel}
    </div></div>
  </div>;
}
