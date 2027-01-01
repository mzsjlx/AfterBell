import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Bell, ChartNoAxesCombined, ChartPie, Check, ChevronRight, Circle, CircleCheck, ClipboardCheck, Eye,
  Globe, HardDrive, MessageCircle, Moon, Sun, Target, Volume2, type LucideIcon,
} from 'lucide-react';
import type { PreferenceProps } from './Preferences';
import type { GradePreference } from './grade-api';
import type { LedgerDto, LedgerWeightsDto } from './ledger-api';
import { groupOf, names, parts, ruleName } from './ledger-utils';
import { usePreferenceRecovery, useStaticCache } from './MobilePreferences';
import {
  applyAppearance, changed, changeFeedback, readFeedback, staticAssets, useSettings, type Settings,
} from './preference-device';
import { timeText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import './desktop-preference-editor.css';

type Device = Pick<PreferenceProps,'auth'|'user'>;
type Panel = Device & Pick<PreferenceProps,'go'> & {initialGroup?:string};
type Content = Panel & {next:Settings;patch:(patch:Partial<Settings>)=>void};
const amount=(bytes:number)=>bytes>0 && bytes<10486?'<0.01':(bytes/1048576).toFixed(2);

function Toggle({icon:Icon,label,name,on,change}:{
  icon:LucideIcon; label:string; name?:string; on:boolean; change:(on:boolean)=>void;
}) {
  return <label className="pe-line"><Icon/>{label}
    <input type="checkbox" aria-label={name ?? label} checked={on} onChange={e=>change(e.target.checked)}/>
  </label>;
}

function LocalFeedback({auth,user}:Device) {
  const [on,set]=useState(()=>readFeedback(user.personal));
  return <Toggle icon={Volume2} label="交互提示音与轻触反馈" name="提示音与轻触反馈" on={on} change={on=>{
    set(on);
    if (!changeFeedback(user.personal,on)) auth.notify('本机无法保存，仅本次有效。');
  }}/>;
}

function Reading({auth,user,go,next,patch}:Content) {
  const {cache}=useStaticCache();
  const teacher=user.active?.role==='teacher';
  const {data}=useAcademic<GradePreference>(auth,'/grades/preferences',{},!teacher);
  const GradeIcon=teacher?ChartPie:Target;
  return <>
    <h3>字体大小</h3>
    <article className="pf-preview pe-reading" data-size={next.density} data-warm={next.eyeCare}>
      <strong>记承天寺夜游</strong>
      <p>庭下如积水空明，水中藻、荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人者耳。</p>
      <small>苏轼　·　宋</small>
    </article>
    <div className="pe-choices" role="group" aria-label="字号与间距">
      {(['compact','standard','comfortable'] as const).map((density,i)=>
        <button key={density} type="button" aria-pressed={density===next.density}
          onClick={()=>patch({density})}>{density===next.density && <Check/>}{['紧凑','标准','舒适'][i]}</button>)}
    </div>
    <Toggle icon={Eye} label="护眼阅读模式" on={next.eyeCare} change={eyeCare=>patch({eyeCare})}/>
    <LocalFeedback {...{auth,user}}/>
    <div className="pe-line"><Globe/>界面语言<small>简体中文</small></div>
    <button type="button" className="pe-line" aria-label="设备与缓存"
      onClick={()=>go({page:'preferences',preferenceTab:'device'})}>
      <HardDrive/>存储空间与缓存<small>{cache?amount(cache.bytes)+' MB':cache===null?'本机不可用':'读取中…'}</small><ChevronRight/>
    </button>
    <button type="button" className="pe-line" aria-label={teacher?'教学偏好':'学习偏好'}
      onClick={()=>go({page:'preferences',preferenceTab:teacher?'rules':'goal'})}>
      <GradeIcon/>{teacher?'评分权重与助教规则':'学习目标与偏好'}
      <small>{data && '每日 '+data.studyMinutes+' 分钟'}</small><ChevronRight/>
    </button>
  </>;
}

function Notices({user,next,patch,go}:Content) {
  const teacher=user.active?.role==='teacher';
  const silent=next.quietMode==='lesson-only';
  return <>
    <div className="pe-banner pe-night">
      <div>
        <span><Moon/>{silent?'全天免打扰':'夜间免打扰'}</span>
        <strong>{silent?'仅保留课堂':timeText(next.quietStart)+' – '+timeText(next.quietEnd)}</strong>
        <button type="button" onClick={()=>go({page:'preferences',preferenceTab:'quiet'})}>免打扰时段<ChevronRight/></button>
      </div>
      <i className="pe-pet"/>
      <input type="checkbox" aria-label="夜间免打扰" checked={next.quietMode!=='off'}
        onChange={e=>patch({quietMode:e.target.checked?'schedule':'off'})}/>
    </div>
    <h3>接收提醒</h3>
    <Toggle label="接收新消息通知" icon={MessageCircle} name="新消息提醒" on={next.message} change={message=>patch({message})}/>
    <Toggle label={teacher?'学生抢答与快答提醒':'课堂签到与快答提醒'} icon={Bell} name="课堂提醒"
      on={next.lesson} change={lesson=>patch({lesson})}/>
    <Toggle label={teacher?'待过目答卷汇总提醒':'作业与测验截止提醒'} icon={ClipboardCheck} name="作业提醒"
      on={next.task} change={task=>patch({task})}/>
  </>;
}

const slots=[1320,1350,1380];
function Quiet({next,patch}:Content) {
  const start=timeText(next.quietStart),end=timeText(next.quietEnd);
  const schedule=next.quietMode==='schedule', silent=next.quietMode==='lesson-only';
  const preset=(v:number)=>schedule && v===next.quietStart && v-900===next.quietEnd;
  const [custom,expand]=useState(schedule && !slots.some(preset));
  const zones=new Set([next.timeZone,Intl.DateTimeFormat().resolvedOptions().timeZone,'Asia/Shanghai','UTC',
    ...(Intl.supportedValuesOf?.('timeZone')??[])]);
  const clock=(label:string,key:'quietStart'|'quietEnd')=><label>{label}
    <input type="time" aria-label={label} required value={timeText(next[key])} onChange={e=>{
      if (!e.target.value) return;
      const [hour,minute]=e.target.value.split(':').map(Number);
      patch({[key]:hour*60+minute,quietMode:'schedule'});
    }}/>
  </label>;
  function choice(text:string,on:boolean,update:Partial<Settings>) {
    return <button className="pe-line pe-slot" type="button" key={text} aria-pressed={on}
      onClick={()=>patch(update)}>{text}{on?<CircleCheck/>:<Circle/>}</button>;
  }
  return <>
    <div className="pe-banner pe-quiet">
      <div><Moon/><strong>{silent?'全天':start}</strong></div>
      <i className="pe-pet"/>
      <div><Sun/><strong>{silent?'静音':end}</strong></div>
    </div>
    <h3>选择时段</h3>
    {slots.map(v=>choice(timeText(v)+' – '+timeText(v-900),preset(v),{quietMode:'schedule',quietStart:v,quietEnd:v-900}))}
    {choice('全天静音（仅保留课堂）',silent,{quietMode:'lesson-only'})}
    <button type="button" className="pe-line pe-open" aria-label="自定义时段" aria-expanded={custom}
      onClick={()=>expand(!custom)}>自定义时段<small>{next.timeZone}</small><ChevronRight/></button>
    {custom && <div className="pe-custom">
      <label>免打扰<select aria-label="免打扰" value={next.quietMode} onChange={e=>patch({quietMode:e.target.value as Settings['quietMode']})}>
        <option value="off">关闭</option><option value="schedule">定时免打扰</option>
        <option value="lesson-only">全天静音，仅保留课堂</option>
      </select></label>
      <label>时区<select aria-label="时区" value={next.timeZone} onChange={e=>patch({timeZone:e.target.value})}>
        {[...zones].map(zone=><option value={zone} key={zone}>{zone==='Asia/Shanghai'?'北京时间 · ':''}{zone}</option>)}
      </select></label>
      {clock('开始时间','quietStart')}{clock('结束时间','quietEnd')}
      {schedule && <small>{start} 至 {next.quietEnd<next.quietStart && '次日 '}{end} 暂停提醒</small>}
    </div>}
  </>;
}

function Storage({auth,user}:Device) {
  const {cache,setCache}=useStaticCache();
  const [clearing,clear]=useState(false);
  const [permission,setPermission]=useState(()=>window.Notification?.permission);
  useEffect(()=>{
    const sync=()=>setPermission(window.Notification?.permission);
    window.addEventListener('focus',sync);
    return ()=>window.removeEventListener('focus',sync);
  },[]);
  return <div className="pe-editor">
    <div className="pe-content">
      <h2>此设备</h2>
      <div className="pe-ring pe-cache">
        <small>界面缓存</small>
        <strong>{cache?amount(cache.bytes):'—'} MB</strong>
      </div>
      <div className="pe-line"><HardDrive/>图片与字体<small>
        {cache?cache.count+' 项':cache===null?'本机不可用':'正在统计'}
      </small></div>
      <div className="pe-actions">
        <small>只清理铃后的静态缓存，保留作业、聊天和待同步附件。</small>
        <button type="button" className="pe-save" aria-label="清理静态缓存" disabled={!cache?.count||clearing} onClick={async()=>{
          if (!cache) return;
          clear(true);
          try {
            const rest=await staticAssets(true);
            setCache(rest);
            auth.notify('已清理 '+Math.max(0,cache.count-rest.count)+' 项静态缓存');
          } catch { auth.notify('无法清理，请稍后重试。'); }
          finally { clear(false); }
        }}>{clearing?'清理中…':'清理缓存'}</button>
      </div>
      <h3>本设备</h3>
      <LocalFeedback {...{auth,user}}/>
      <div className="pe-line"><Bell/>浏览器通知
        <small>{permission==='granted'?'已允许':permission==='denied'?'已阻止':permission==='default'?'未询问':'不可用'}</small>
        {permission==='default' && user.personal && <button type="button" onClick={async()=>{
          try {setPermission(await Notification.requestPermission());}
          catch {auth.notify('无法申请，请在浏览器设置中查看。');}
        }}>申请通知权限</button>}
      </div>
      <small>{user.personal?'本机偏好仅保存到这台设备':'公共设备 · 退出后还原'} · 当前仅提供站内提醒</small>
    </div>
  </div>;
}

const gradeColors=['#edac35','#7d9fdc','#e38768','#95a1b5'];
const gradeLabels=['课堂表现与出勤','课后作业','随堂与章节测试','阶段综合考试'];

// Only proposals live here. Publishing a rule remains a separate ledger operation.
function GradePreview({book,choose,go}:{book:LedgerDto;choose:(groupId:string)=>void;go:Panel['go']}) {
  const group=groupOf(book);
  const stored=book.rule.weights;
  const [weights,preview]=useState<LedgerWeightsDto>(stored);
  if (!group) return <p>暂无可查看的教学班</p>;
  const edited=parts.some(p=>weights[p]!==stored[p]);
  function adjust(key:'classroom'|'homework'|'test',value:number) {
    const other=100-weights.exam-weights[key];
    const amount=Math.min(value,100-other);
    preview({...weights,[key]:amount,exam:100-other-amount});
  }
  return <>
    <div className="pe-title">
      <h2>平时总评权重</h2>
      <select aria-label="选择教学班" value={group.id} onChange={e=>choose(e.target.value)}>
        {book.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
      </select>
      <strong>合计 100%</strong>
    </div>
    <div className="pe-stack" aria-hidden="true">{parts.map((k,i)=>weights[k]>0 &&
      <span key={k} style={{flex:weights[k],background:gradeColors[i]}}/>)}</div>
    {parts.map((k,i)=><div className="pe-line pe-weight" key={k}
      style={{'--pe-tint':gradeColors[i],'--pe-pct':weights[k]+'%'} as CSSProperties}>
      <span>{gradeLabels[i]}</span>
      {k==='exam'?<small>自动补齐</small>:
        <input type="range" min={0} max={100} aria-label={names[k]+'权重'} value={weights[k]}
          onChange={e=>adjust(k,e.target.valueAsNumber)}/>}
      <strong>{weights[k]}%</strong>
    </div>)}
    <div className="pe-context">
      <small>{edited?'仅试算，不改动成绩':ruleName(book.rule.revision)}</small>
      {edited && <button type="button" onClick={()=>preview(stored)}>恢复原权重</button>}
      <button type="button" onClick={()=>go({page:'ledger',groupId:group.id,ledgerTab:'rules'})}>
        {book.canEdit?'调整权重':'查看规则'}<ChevronRight/>
      </button>
    </div>
  </>;
}

function TeacherRules({auth,go,next,update,initialGroup}:Panel & {next:GradePreference;update:(value:GradePreference)=>void}) {
  const [groupId,choose]=useState(initialGroup);
  const query=useAcademic<LedgerDto>(auth,'/grades/ledger',{groupId,limit:1});
  const book=query.data;
  return <>
    {book?<GradePreview key={book.groupId} {...{book,choose,go}}/>:<Pending {...query}/>}
    <h3>助教规则</h3>
    <Toggle icon={ClipboardCheck} label="允许助教提供初审建议" on={next.assist}
      change={assist=>update({...next,assist})}/>
    <button type="button" className="pe-line" onClick={()=>go({page:'ledger',groupId:book?.groupId ?? groupId})}>
      <ChartNoAxesCombined/>课堂互动加分<small>查看成绩台账</small><ChevronRight/>
    </button>
  </>;
}

function Goal({next,go,update}:Panel & {next:GradePreference;update:(value:GradePreference)=>void}) {
  const minutes=Number.isNaN(next.studyMinutes)?'':next.studyMinutes;
  return <>
    <h2>每日自习专注目标</h2>
    <div className="pe-ring pe-goal" style={{'--pe-angle':Math.max(0,Math.min(360,(minutes||0)*6))+'deg'} as CSSProperties}>
      <i className="pe-pet"/>
      <div><strong>{minutes===''?'—':minutes}</strong> 分钟</div>
      <small>每日自习目标</small>
    </div>
    <div className="pe-choices">
      {[15,30,45,60].map(studyMinutes=><button type="button" key={studyMinutes}
        aria-pressed={minutes===studyMinutes} onClick={()=>update({...next,studyMinutes})}>
        {minutes===studyMinutes && <Check/>}{studyMinutes} 分钟</button>)}
    </div>
    <div className="pe-context">
      <label>自定义<input aria-label="每日自习时长" type="number" min={0} max={600} step={1} required
        value={minutes} onChange={e=>update({...next,studyMinutes:e.target.valueAsNumber})}/>分钟</label>
      <button type="button" onClick={()=>go({page:'ledger'})}>平时分与学情<ChevronRight/></button>
    </div>
  </>;
}

function Editor<T extends GradePreference|Settings>({auth,initial,hint,render,back}:{
  auth:Device['auth']; initial:T; hint?:string; render:(next:T,update:(draft:T)=>void)=>ReactNode; back:()=>void;
}) {
  const [base,sync]=useState(initial);
  const [next,set]=useState(initial);
  const [error,report]=useState('');
  const {saving,write}=useMutation(auth);
  const isGrade='studyMinutes' in base;
  const recovery=usePreferenceRecovery(auth,isGrade?'/grades/preferences':'/community/preference-get',base,next,(latest,draft)=>{
    sync(latest);
    set(draft);
    if ('density' in latest) applyAppearance(latest);
  });
  const dirty=JSON.stringify(next)!==JSON.stringify(base);
  const busy=saving||recovery.loading;
  const submit=isGrade?'保存偏好':'保存设置';
  useEffect(()=>{
    if (!dirty) return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  return <form className="pe-editor" data-paper-leave={dirty?'设置尚未保存，确定离开？':undefined} onSubmit={event=>{
    event.preventDefault();
    if (busy||recovery.conflict) return;
    if (!dirty) return back();
    recovery.clear();
    if ('quietMode' in next && next.quietStart===next.quietEnd) return report('开始和结束时间不能相同。');
    report('');
    const payload:Partial<Settings & GradePreference>={...next};
    delete payload.feedbackEnabled;
    write<T>(isGrade?'/grades/preference':'/community/preference-save',payload,saved=>{
      // The notification/reading endpoint only acknowledges the new revision.
      const committed={...next,...saved};
      sync(committed);
      set(committed);
      if (!isGrade) window.dispatchEvent(new Event(changed));
      auth.notify(isGrade?'偏好已保存':'设置已保存');
    },recovery.fail);
  }}>
    <div className="pe-content">
      <fieldset disabled={busy}>{render(next,draft=>{report('');set(draft);})}</fieldset>
    </div>
    <footer className="pe-bottom">
      {recovery.panel}
      {error && <div role="alert">{error}</div>}
      <div className="pe-actions">
        {hint && <small>{hint}</small>}
        {dirty && <button type="button" className="pe-cancel" disabled={busy} onClick={back}>取消</button>}
        {!recovery.conflict && <button type="submit" className="pe-save" disabled={busy} aria-label={submit}>
          {saving?'保存中…':'完成'}</button>}
      </div>
    </footer>
  </form>;
}

function AccountEditor(props:PreferenceProps) {
  const {auth,route,back}=props;
  const resource=useSettings(auth);
  if (!resource.data) return <Pending {...resource}/>;
  const tab=route.preferenceTab;
  const Page=tab==='notices'?Notices:tab==='quiet'?Quiet:Reading;
  return <Editor key={tab} initial={resource.data} {...{auth,back}}
    hint={Page===Notices?'仅影响站内提醒，保留消息和未读记录。':undefined}
    render={(next,update)=><Page {...props} next={next} patch={draft=>update({...next,...draft})}/>}/>;
}

function GradeEditor(props:PreferenceProps & {initialGroup?:string}) {
  const {auth,back,user}=props;
  const resource=useAcademic<GradePreference>(auth,'/grades/preferences',{});
  if (!resource.data) return <Pending {...resource}/>;
  const teacher=user.active?.role==='teacher';
  const Page=teacher?TeacherRules:Goal;
  return <Editor initial={resource.data} {...{auth,back}} hint={teacher?'只保存助教偏好，正式规则在成绩台账中调整。':undefined}
    render={(next,update)=><Page {...props} {...{next,update}}/>}/>;
}

export function DesktopPreferenceEditor(props:PreferenceProps & {initialGroup?:string}) {
  const tab=props.route.preferenceTab;
  if (tab==='device') return <Storage {...props}/>;
  if (tab==='goal' || tab==='rules') return <GradeEditor {...props}/>;
  return <AccountEditor {...props}/>;
}
