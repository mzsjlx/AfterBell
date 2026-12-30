import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Bell, Camera, ChartPie, Check, ChevronRight, Eye, FileCheck2, Globe, HardDrive, Headphones,
  History, Inbox, Lock, MessageCircle, Mic, Moon, Sun, Target, Volume2, type LucideIcon,
} from 'lucide-react';
import { type Settings, changeFeedback, changed, readFeedback, staticAssets } from './preference-device';
import { preferenceTitles } from './mobile-pref-titles';
import { RequestFailure, type Controls } from './auth';
import type { PreferenceProps } from './Preferences';
import type { GradePreference } from './grade-api';
import type { LedgerDto } from './ledger-api';
import { groupOf, names as gradeNames, parts, ruleName } from './ledger-utils';
import { errorText, timeText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import './mobile-prefs.css';

type DeviceProps = Pick<PreferenceProps,'user'|'auth'>;
type PanelProps = DeviceProps & Pick<PreferenceProps,'go'>;

// Keep the failed write (including its retry key) separate from the read used
// to reconcile two devices. Never discard the form until the read succeeds.
export function usePreferenceRecovery<T extends Settings | GradePreference>(
  auth:Controls, path:'/community/preference-get'|'/grades/preferences',
  base:T|undefined, draft:T|undefined, apply:(latest:T, next:T)=>void,
) {
  const {write:read, saving:loading}=useMutation(auth);
  const [issue,setIssue]=useState<{conflict:boolean; detail:string}>();
  const [readError,report]=useState('');
  const clear=()=>{setIssue(undefined);report('')};
  function fail(error:unknown) {
    const conflict=error instanceof RequestFailure &&
      error.code===(path==='/grades/preferences'?'PAPER_CONFLICT':'PREFERENCE_CHANGED');
    setIssue({conflict,detail:conflict?'保留本次修改，或重新读取其他设备的设置。':
      error instanceof RequestFailure ? errorText(error) : '修改已保留，请在联网后再次保存。'});
  }
  function resolve(keep:boolean) {
    if (!base || !draft || loading) return;
    if (!keep && !window.confirm('重新读取会放弃本次修改，确定继续？')) return;
    report('');
    read<T>(path,{},latest=>{
      const next={...latest};
      // Reapply only the fields this device actually changed. In particular,
      // a quiet-hours edit must not revert another device's reading settings.
      if (keep) for (const key of Object.keys(base) as (keyof T)[]) {
        if (key!=='revision' && draft[key]!==base[key]) next[key]=draft[key];
      }
      apply(latest,next);
      clear();
      auth.notify(keep && JSON.stringify(latest)!==JSON.stringify(next) ? '修改已保留，请核对后保存' : '已同步最新设置');
    },()=>report('未能读取最新设置，修改仍保留。'));
  }
  const panel=issue && <section className="pf-recovery" role="alert">
    <strong>{issue.conflict?'其他设备已更新设置':'未能确认保存'}</strong>
    <p>{readError || issue.detail}</p>
    <div>
      <button type="button" onClick={()=>resolve(false)}>重新读取</button>
      {issue.conflict && <button type="button" className="acc-cta" onClick={()=>resolve(true)}>保留我的修改</button>}
    </div>
  </section>;
  return {loading,fail,clear,panel,conflict:issue?.conflict};
}

type RowProps = {
  icon:LucideIcon; label:string; name?:string; value?:string; detail?:string; open?:()=>void;
};

function Copy({icon:Icon,label,detail}:RowProps) {
  return <>
    <span className="acc-icon"><Icon size={21}/></span>
    <span className="acc-row-copy">{label}{detail && <small>{detail}</small>}</span>
  </>;
}

function Row(props:RowProps) {
  const content = <><Copy {...props}/>{props.value && <span className="acc-value">{props.value}</span>}</>;
  return props.open ? <button type="button" className="acc-row" aria-label={props.name||props.label} onClick={props.open}>
    {content}<ChevronRight size={16} className="acc-arrow"/>
  </button> : <div className="acc-row">{content}</div>;
}

type SwitchProps = {on:boolean; change:(value:boolean)=>void; disabled?:boolean};
function Switch({name,on,change,disabled}: SwitchProps & {name:string}) {
  return <span className="acc-toggle" aria-checked={on}>
    <input type="checkbox" aria-label={name} disabled={disabled} checked={on} onChange={e=>change(e.target.checked)}/>
    <span/>
  </span>;
}

export function MobileOption(props: RowProps & SwitchProps) {
  return <label className="acc-row"><Copy {...props}/><Switch {...props} name={props.name||props.label}/></label>;
}

export function FeedbackOption({auth,user,desktop}:DeviceProps & {desktop?:boolean}) {
  const [enabled,set] = useState(()=>readFeedback(user.personal));
  function change(value:boolean) {
    set(value);
    if (!changeFeedback(user.personal,value)) auth.notify('本机无法保存，仅本次有效。');
  }
  if (desktop) return <label className="pf-toggle">
    提示音与轻触反馈<input type="checkbox" checked={enabled} onChange={event=>change(event.target.checked)}/>
  </label>;
  return <MobileOption icon={Volume2} label="交互提示音与轻触反馈" name="提示音与轻触反馈"
    on={enabled} change={change}/>;
}

export function useStaticCache() {
  const [cache,setCache] = useState<Awaited<ReturnType<typeof staticAssets>>|null>();
  useEffect(()=>{
    let alive=true;
    staticAssets().then(value=>{if (alive) setCache(value);},()=>{if (alive) setCache(null);});
    return ()=>{alive=false;};
  },[]);
  return {cache,setCache};
}

export function MobileGeneral({user,auth,go,data,density,reload}:PanelProps & {
  data:Settings; density:string; reload:()=>void;
}) {
  const teacher = user.active?.role==='teacher';
  const studying = teacher || user.active?.role==='student';
  const grade = useAcademic<GradePreference>(auth,'/grades/preferences',{},studying);
  const {cache} = useStaticCache();
  const {write,saving} = useMutation(auth);
  const [error,fail] = useState('');
  const open = (preferenceTab:string)=>()=>go({page:'preferences',preferenceTab});
  const jump = (tab:string,icon:LucideIcon, name?:string,value?:string) =>
    <Row label={preferenceTitles[tab]} {...{icon,name,value}} open={open(tab)}/>;
  const size = data.density==='compact'?14:data.density==='comfortable'?18:16;
  return <>
    <button type="button" className="acc-type-preview" aria-label="字号与阅读" onClick={open('reading')}>
      <span className="acc-specimen" style={{fontSize:size*2.2}}>字 Aa</span>
      <span>字体大小<small>{density}</small></span><ChevronRight size={18}/>
    </button>
    <section className="acc-group">
      <MobileOption label="护眼阅读模式" icon={Eye} on={data.eyeCare} disabled={saving} change={eyeCare=>{
        const {feedbackEnabled,...input}=data;
        fail('');
        write('/community/preference-save',{...input,eyeCare},()=>{
          window.dispatchEvent(new Event(changed));
          auth.notify('设置已保存');
        },e=>fail(errorText(e)));
      }}/>
      {error && <div role="alert" className="mat-error">{error} <button type="button" className="mat-link" onClick={reload}>重新读取</button></div>}
      <FeedbackOption {...{auth,user}}/>
      <Row icon={Globe} label="界面语言" value="简体中文"/>
    </section>
    <h2>{studying ? teacher?'教学偏好':'学习偏好' : '本设备'}</h2>
    <section className="acc-group">
      {studying && (teacher ? jump('rules',ChartPie,'教学偏好') :
        jump('goal',Target,'学习偏好',grade.data && '每日 '+grade.data.studyMinutes+' 分钟'))}
      <Row icon={HardDrive} label="存储空间与缓存" name="设备与缓存" open={open('device')}
        value={cache?(cache.bytes/1024/1024).toFixed(2)+' MB':cache===null?'本机不可用':'读取中…'}/>
    </section>
    <h2>通知与支持</h2>
    <section className="acc-group">
      {jump('notices',Bell,undefined,data.quietMode==='off'?'':data.quietMode==='schedule'?'定时免打扰':'全天静音')}
      {jump('privacy',Lock,'隐私与协议')}
      {jump('help',Headphones)}
      {data.feedbackEnabled && jump('tickets',History)}
      {data.feedbackEnabled && user.active?.role==='admin' && jump('queue',Inbox)}
    </section>
  </>;
}

function GradeWeights({auth,go}:Pick<PanelProps,'auth'|'go'>) {
  const [groupId,choose]=useState<string>();
  const query=useAcademic<LedgerDto>(auth,'/grades/ledger',{groupId,limit:1});
  const book=query.data;
  if (!book) return <Pending {...query}/>;
  const group=groupOf(book);
  if (!group) return <section className="acc-group">
    <Row icon={ChartPie} label="平时总评权重" detail="暂无可查看的教学班" open={()=>go({page:'ledger'})}/>
  </section>;
  const {revision,weights}=book.rule;
  const colors=['#f7b844','#7aabdf','#e69577','#8a92a1'];
  return <section className="acc-grades">
    <h3>平时总评权重<span>{ruleName(revision)}</span></h3>
    <label className="mat-field">
      <select aria-label="选择教学班" value={group.id} onChange={e=>choose(e.target.value)}>
        {book.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
      </select>
    </label>
    <div className="acc-mix" aria-hidden="true">{parts.map((key,i)=>
      <i key={key} style={{width:weights[key]+'%',background:colors[i]}}/>)}</div>
    {parts.map((key,i)=><div className="acc-rule" key={key}>
      <div><i aria-hidden="true" style={{background:colors[i]}}/>{gradeNames[key]}<b>{weights[key]}%</b></div>
    </div>)}
    <button type="button" className="acc-link" onClick={()=>go({page:'ledger',groupId:group.id,ledgerTab:'rules'})}>
      {book.canEdit?'调整权重':'查看规则'}<ChevronRight size={15}/>
    </button>
  </section>;
}

export function MobileGradePreference({auth,go,user}: PanelProps) {
  const teacher = user.active?.role==='teacher';
  const result = useAcademic<GradePreference>(auth,'/grades/preferences',{});
  const {write,saving} = useMutation(auth);
  const [next,set] = useState<GradePreference>();
  const [latest,sync] = useState<GradePreference>();
  const data = latest??result.data;
  const current = next??data;
  const recovery = usePreferenceRecovery(auth,'/grades/preferences',data,current,(base,draft)=>{
    sync(base);set(draft);
  });
  if (!data || !current) return <Pending {...result}/>;
  const dirty = current.studyMinutes!==data.studyMinutes || current.assist!==data.assist;
  return <form data-paper-leave={dirty?'偏好尚未保存，确定离开？':undefined}
    onSubmit={e=>{
      e.preventDefault();
      if (saving||!dirty||recovery.loading||recovery.conflict) return;
      recovery.clear();
      write('/grades/preference',current,()=>{
        sync(undefined);
        set(undefined);
        auth.notify('偏好已保存');
        result.reload();
      },recovery.fail);
    }}>
    <fieldset disabled={saving||recovery.loading}>
      {teacher ? <>
        <GradeWeights {...{auth,go}}/>
        <h2>助教规则</h2>
        <section className="acc-group">
          <MobileOption icon={FileCheck2} label="允许助教提供初审建议" detail="成绩仍由教师复核与发布"
            on={current.assist} change={assist=>set({...data,assist})}/>
        </section>
      </> : <>
        <section className="acc-goal">
          <h3>每日自习专注目标</h3>
          <div className="acc-dial" style={{'--acc-arc':Math.min(360,(current.studyMinutes||0)*6)+'deg'} as CSSProperties}>
            <div><span aria-hidden="true" className="letter-pet pose-medal"/>
              <strong>{Number.isNaN(current.studyMinutes)?'–':current.studyMinutes}</strong>分钟</div>
          </div>
        </section>
        <section className="acc-pills">
          {[15,30,45,60].map(studyMinutes=><button key={studyMinutes} type="button"
            aria-pressed={current.studyMinutes===studyMinutes} onClick={()=>set({...data,studyMinutes})}>{studyMinutes} 分</button>)}
        </section>
        <label className="mat-field">自定义分钟数
          <input name="minutes" aria-label="每日自习时长" type="number" min={0} max={600} required inputMode="numeric"
            value={Number.isNaN(current.studyMinutes)?'':current.studyMinutes}
            onChange={e=>set({...data,studyMinutes:e.target.valueAsNumber})}/>
        </label>
        <button type="button" className="acc-link" onClick={()=>go({page:'ledger'})}>平时分与学情<ChevronRight size={16}/></button>
      </>}
      {recovery.panel}
      {!recovery.conflict && <button className="acc-cta" type="submit" disabled={!dirty||saving}>保存偏好</button>}
    </fieldset>
  </form>;
}

type EditorProps = {next:Settings; patch:(value:Partial<Settings>)=>void};
export function MobileReading({next,patch,names}:EditorProps & {names:Record<string,string>}) {
  return <>
    <article className="pf-preview acc-read" data-size={next.density} data-warm={next.eyeCare}>
      <span>阅读预览</span><h3>记承天寺夜游</h3>
      <p>庭下如积水空明，水中藻、荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人者耳。</p>
      <footer>苏轼　·　宋</footer>
    </article>
    <h2>字号</h2>
    <div className="acc-pills acc-fonts" role="group" aria-label="字号与间距">
      {Object.entries(names).map(([density,label],i)=>
        <button key={density} type="button" aria-pressed={density===next.density}
          onClick={()=>patch({density:density as Settings['density']})}>
          <span aria-hidden="true" style={{fontSize:17+5*i}}>Aa</span>{label}</button>)}
    </div>
    <section className="acc-group">
      <MobileOption icon={Eye} label="护眼阅读模式" on={next.eyeCare} change={eyeCare=>patch({eyeCare})}/>
    </section>
  </>;
}

export function MobileNotices({next,patch,teacher,children}:EditorProps & {teacher:boolean;children:ReactNode}) {
  const [expanded,expand] = useState(false);
  const schedule=next.quietMode==='schedule';
  const silent=next.quietMode==='lesson-only';
  const start=timeText(next.quietStart), end=timeText(next.quietEnd);
  return <>
    {!expanded && <section className={'acc-sleep'+(next.quietMode==='off'?' off':'')}>
      <span aria-hidden="true" className="letter-pet pose-moon"/>
      <div>{silent?'全天免打扰':'夜间免打扰'}</div>
      <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
        <strong>{silent?'仅保留课堂':start+' – '+end}</strong>
        <span>免打扰时段<ChevronRight size={15}/></span>
      </button>
      <Switch name="夜间免打扰" on={next.quietMode!=='off'} change={on=>patch({quietMode:on?'schedule':'off'})}/>
    </section>}
    {expanded && <section className="pf-schedule">
      <div className="acc-horizon">
        <div><Moon size={21}/><strong>{silent?'全天':start}</strong></div>
        <span aria-hidden="true" className="letter-pet pose-moon"/>
        <div><Sun size={23}/><strong>{silent?'静音':end}</strong></div>
      </div>
      <h2>选择时段</h2>
      <section className="acc-group">
        {[1320,1350,1380].map(from=>{
          const to=from-900;
          const active=schedule && next.quietStart===from && next.quietEnd===to;
          return <button type="button" key={from} aria-pressed={active} className="acc-row acc-slot"
            onClick={()=>patch({quietMode:'schedule',quietStart:from,quietEnd:to})}>
            {timeText(from)} – {timeText(to)}<span>{active && <Check size={16}/>}</span>
          </button>;
        })}
        <button type="button" aria-pressed={silent} className="acc-row acc-slot" onClick={()=>patch({quietMode:'lesson-only'})}>
          全天静音（仅保留课堂）<span>{silent && <Check size={16}/>}</span>
        </button>
      </section>
      {schedule && children}
      <button type="button" className="acc-link" onClick={()=>expand(false)}>收起时段</button>
    </section>}
    <h2>接收提醒</h2>
    <section className="acc-group">
      <MobileOption icon={MessageCircle} label="接收新消息通知" name="新消息提醒" on={next.message} change={message=>patch({message})}/>
      <MobileOption icon={Bell} label={teacher?'学生抢答与快答提醒':'课堂签到与快答提醒'} name="课堂提醒"
        on={next.lesson} change={lesson=>patch({lesson})}/>
      <MobileOption icon={FileCheck2} label={teacher?'待过目答卷汇总提醒':'作业与测验截止提醒'} name="作业提醒"
        on={next.task} change={task=>patch({task})}/>
    </section>
    <label className="pf-mode">免打扰
      <select aria-label="免打扰" value={next.quietMode} onChange={e=>{
        patch({quietMode:e.target.value as Settings['quietMode']});
        expand(true);
      }}>
        <option value="off">关闭</option><option value="schedule">定时免打扰</option>
        <option value="lesson-only">全天静音，仅保留课堂</option>
      </select>
    </label>
    <small>仅影响站内提醒，消息和未读记录会保留。</small>
  </>;
}

function useMediaAccess() {
  const [access,set]=useState<Partial<Record<'camera'|'microphone',PermissionState>>>({});
  useEffect(()=>{
    // Reading permission state must never start a capture or prompt on page load.
    if (!navigator.permissions?.query) return;
    const controller = new AbortController();
    for (const name of ['camera','microphone'] as const) {
      navigator.permissions.query({name:name as PermissionName}).then(status=>{
        if (controller.signal.aborted) return;
        const update=()=>set(values=>({...values,[name]:status.state}));
        status.addEventListener('change',update,{signal:controller.signal});
        update();
      }).catch(()=>{/* Some WebViews do not expose these permission names. */});
    }
    return ()=>controller.abort();
  },[]);
  return access;
}

export function PermissionEntry({open}:{open:()=>void}) {
  const {camera,microphone}=useMediaAccess();
  const count=Number(camera==='granted')+Number(microphone==='granted');
  return <button type="button" className="acc-privacy" aria-label="系统权限管理" onClick={open}>
    <div><div className="acc-perms">
      <span data-on={camera==='granted'}><Camera size={24}/></span>
      <span data-on={microphone==='granted'}><Mic size={24}/></span>
    </div><small>{camera&&microphone?'已开启 '+count+' / 2':'由系统管理'}</small></div>
    <div>系统权限管理<ChevronRight size={20}/></div>
  </button>;
}

export function Permissions() {
  const {camera,microphone}=useMediaAccess();
  const label=(state?:PermissionState)=>!state?'由系统管理':({granted:'已允许',denied:'已阻止',prompt:'使用时询问'})[state];
  return <>
    <section className="acc-group acc-grants">
      <Row icon={Camera} label="相机" value={label(camera)} detail="拍照作答"/>
      <Row icon={Mic} label="麦克风" value={label(microphone)} detail="语音提问"/>
    </section>
    <small>如需调整，请前往系统的应用权限或浏览器的网站设置。</small>
  </>;
}
