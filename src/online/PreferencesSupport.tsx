import { useRef, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, ChevronDown, ChevronRight, Heart, Mail, Maximize2,
  MessageSquarePlus, Minimize2, PenLine, Send } from 'lucide-react';
import type { components } from './generated/api';
import type { PreferenceProps } from './Preferences';
import { stamp } from './MaterialTools';
import { Pager, Pending, SearchField, PAGE_SIZE } from './StudyTools';
import { useAcademic, useMutation, errorText } from './study';
import './desktop-support.css';

type HelpList = components['schemas']['HelpListDto'];
type TicketsData = components['schemas']['SupportListDto'];
type Ticket = components['schemas']['SupportTicketDto'];
type Receipt = components['schemas']['PreferenceReceiptDto'];
const categories = {suggestion:'功能建议',experience:'界面体验',issue:'异常反馈'};
const statuses = {submitted:'待受理',accepted:'已受理',resolved:'已处理'};
const receipt = (id:string)=>id.slice(0,8).toUpperCase();

export function Help({auth,route,go,enabled,mobile,desk,user}:PreferenceProps & {enabled:boolean}) {
  const result = useAcademic<HelpList>(auth,'/community/preference-help',{q:route.q,section:route.kind});
  const {write,saving} = useMutation(auth);
  const [voted,mark] = useState<string[]>([]);
  const {data} = result;
  function contact(article?:string) {
    if (desk) return <button type="button" className="pcsf-write"
      onClick={()=>go({page:'preferences',preferenceTab:'feedback',article})}>
      {article?<>去反馈<ChevronRight/></>:<><PenLine/>写反馈</>}
    </button>;
    if (mobile && !article) return <button type="button" className="acc-write" onClick={()=>go({page:'preferences',preferenceTab:'feedback'})}>
      <Mail size={19}/>提交意见反馈<ArrowUpRight size={18}/>
    </button>;
    return <button type="button" className="mat-action" onClick={()=>go({page:'preferences',preferenceTab:'feedback',article})}>
      <MessageSquarePlus size={17}/>{article?'去反馈':'提交意见反馈'}</button>;
  }
  const search = <SearchField route={route} go={go} label="搜索帮助" placeholder={desk?'搜索问题或解答':mobile?'搜索常见问题':undefined}/>;
  const first=user.active?.role==='teacher'?'publish':'checkin';
  const items=desk && data ? [...data.items].sort((a,b)=>Number(b.article===first)-Number(a.article===first)):data?.items;
  return <section className={desk?'pcsf-support pcsf-help':'pf-stack'}>
    {desk ? <><div className="pcsf-title"><h2>常见问题</h2>{enabled && contact()}</div>{search}</>:mobile ? <section className="acc-help">
      <strong>想了解什么？</strong>
      <span aria-hidden="true" className="letter-pet pose-headset"/>
      {search}
    </section> : <><h2>帮助与反馈</h2>{search}</>}
    {data && items ? <>
      <div className={desk?'pcsf-filter':mobile?'pf-filter':undefined}>
      {mobile && <h2>常见问题</h2>}
      <label className="mat-field">{!mobile && !desk && '问题分类'}
        <select aria-label="问题分类" value={route.kind||''} onChange={event=>go({...route,kind:event.target.value||undefined},true)}>
          <option value="">全部问题</option>
          {data.sections.map(section=><option key={section}>{section}</option>)}
        </select>
      </label>
      </div>
      <div className={desk?'pcsf-questions':'pf-panel'}>
        {!data.items.length && <p>没有找到相关问题</p>}
        {items.map((item,index)=>{
          const active=item.helpful||voted.includes(item.article);
          return <details key={item.article} className="pf-faq"
            open={desk && !index && !route.q && !route.kind ? true : undefined}>
            <summary>{item.title}<ChevronDown size={18}/></summary>
            <p>{item.answer}</p>
            <div className="mat-actions">
              <button type="button" className="mat-action" disabled={active||saving} aria-pressed={active}
                onClick={()=>write('/community/preference-vote',{article:item.article},()=>{
                  mark(prev=>[...prev,item.article]);
                  auth.notify('感谢反馈');
                })}>{desk?<Heart/>:<CheckCircle2 size={17}/>}{active?'已标记有帮助':'有帮助'}</button>
              {enabled && contact(item.article)}
            </div>
          </details>;
        })}
      </div>
      {enabled ? !desk && contact() : <small>请切换到学校身份后向学校管理员反馈。</small>}
    </> : <Pending {...result}/>}
  </section>;
}

function RecentFeedback({auth,go}:Pick<PreferenceProps,'auth'|'go'>) {
  const result=useAcademic<TicketsData>(auth,'/community/preference-tickets',{offset:0,limit:2});
  const records=()=>go({page:'preferences',preferenceTab:'tickets'});
  return <section className="pcsf-recent">
    <div className="pcsf-title"><strong>最近反馈</strong>
      <button type="button" onClick={records}>我的反馈<ChevronRight/></button>
    </div>
    {result.data ? result.data.items.length ? result.data.items.map(item=>
      <button type="button" className="pcsf-receipt" key={item.ticketId} onClick={records}>
        <Mail/><strong>{categories[item.category]}</strong><span>{item.body}</span>
        <small>{stamp(item.createdAt)}</small>
      </button>) : <small>暂无反馈</small> : <Pending {...result}/>}
  </section>;
}

export function Feedback({auth,route,go,user,mobile,desk}:PreferenceProps) {
  const [category,choose] = useState('suggestion');
  const [body,set] = useState('');
  const [error,report] = useState('');
  const [ticket,done] = useState('');
  const [expanded,expand] = useState(false);
  const input=useRef<HTMLTextAreaElement>(null);
  const {write,saving} = useMutation(auth);
  if (ticket) return <section className={desk?'pcsf-support pcsf-sent':'pf-stack'}>
    <h2>反馈已提交</h2>
    <article className="pf-panel">
      <strong>回执号 · {receipt(ticket)}</strong>
      <small>{user.active?.workspaceName} · 待受理</small>
    </article>
    <button type="button" className="mat-action mat-primary" onClick={()=>go({page:'preferences',preferenceTab:'tickets'},true)}>查看受理记录</button>
  </section>;
  return <form className={desk?'pcsf-support pcsf-feedback':'pf-stack'} data-paper-leave={body?'反馈尚未提交，确定离开？':undefined}
    onSubmit={event=>{
      event.preventDefault();
      if (!body.trim() || saving) return;
      report('');
      write<Receipt>('/community/preference-submit',{category,article:route.article,body:body.trim()},result=>{
        set('');
        done(result.ticketId!);
      },e=>report(errorText(e)));
    }}>
    {desk?<strong>反馈类型</strong>:!mobile && <h2>意见反馈</h2>}
    <div className={desk?'pcsf-choices':mobile?'acc-pills':'pf-choice'} role="group" aria-label="反馈类型">
      {Object.entries(categories).map(([key,label])=><button key={key} type="button" aria-pressed={category===key}
        disabled={saving} onClick={()=>choose(key)}>{desk && category===key && <Check/>}{label}</button>)}
    </div>
    {route.article && <small>已关联上一个帮助问题</small>}
    {desk ? <div className="pcsf-letter" data-expanded={expanded}>
      <textarea ref={input} required aria-label="反馈内容" disabled={saving} maxLength={1500} value={body} onChange={e=>set(e.target.value)}
        placeholder={category==='issue'?'发生了什么？可以怎样重现？':'请写下你的想法…'} />
      <div><small>{body.length} / 1500 字</small>
        <button type="button" aria-label={expanded?'收起输入框':'展开输入框'} aria-pressed={expanded}
          onClick={()=>{expand(!expanded);input.current?.focus();}}>{expanded?<Minimize2/>:<Maximize2/>}</button>
      </div>
    </div> : <label className={mobile?'acc-post':'mat-field'}>{!mobile && '反馈内容'}
      <textarea required aria-label="反馈内容" disabled={saving} rows={7} maxLength={1500} value={body} onChange={e=>set(e.target.value)}
        placeholder={category==='issue'?'发生了什么？可以怎样重现？':'请写下你的想法…'} />
      {mobile ? <><span>{body.length} / 1500 字</span><span aria-hidden="true" className="letter-pet"/></>
        : <small>{body.length} / 1500</small>}
    </label>}
    {!desk && <small>提交给{user.active?.workspaceName}管理员。请勿填写密码、验证码或同学的个人资料。</small>}
    {error && <p role="alert" className="mat-error">{error}</p>}
    {desk?<><div className="pcsf-submit">
      <small>提交给{user.active?.workspaceName}管理员。请勿填写密码、验证码或同学的个人资料。</small>
      <button type="submit" disabled={saving||!body.trim()}>{saving?'提交中…':'提交反馈'}<Send/></button>
    </div><RecentFeedback auth={auth} go={go}/></>:<button type="submit" disabled={saving||!body.trim()} className={mobile?'acc-cta':'mat-action mat-primary'}>
      {mobile && <Send size={17}/>}{saving?'提交中…':'提交反馈'}</button>}
  </form>;
}

function Review({auth,ticket,reload,busy,edit}:Pick<PreferenceProps,'auth'> & {
  ticket:Ticket;reload:()=>void;busy:boolean;edit:(id:string)=>void;
}) {
  const {write,saving} = useMutation(auth);
  const [reply,set] = useState('');
  const [error,report] = useState('');
  const resolve = ticket.status==='accepted';
  return <form className="pf-stack" data-paper-leave={reply?'回复尚未提交，确定离开？':undefined}
    onSubmit={event=>{
      event.preventDefault();
      if (busy || saving || resolve&&!reply.trim()) return;
      edit(ticket.ticketId);
      report('');
      write('/community/preference-handle',{ticketId:ticket.ticketId,revision:ticket.revision,reply:reply.trim()},()=>{
        edit('');
        reload();
        auth.notify(resolve?'处理结果已发送':'反馈已受理');
      },e=>{ if (!reply) edit(''); report(errorText(e)); });
    }}>
    <label className="mat-field">{resolve?'处理结果':'受理说明（选填）'}
      <textarea rows={3} maxLength={600} aria-label="回复反馈" required={resolve} disabled={busy||saving}
        value={reply} onChange={e=>{set(e.target.value);edit(e.target.value?ticket.ticketId:'');}}
        placeholder={busy?'请先处理正在编辑的回复':'提交后将对反馈人可见'} />
    </label>
    {error && <p role="alert" className="mat-error">{error}</p>}
    <button type="submit" className="mat-action mat-primary" disabled={busy||saving||resolve&&!reply.trim()}>
      {resolve?'回复并完成':'受理反馈'}
    </button>
  </form>;
}

export function Tickets({auth,route,go,desk}:PreferenceProps) {
  const queue = route.preferenceTab==='queue';
  const [editing,edit] = useState('');
  const result = useAcademic<TicketsData>(auth,'/community/preference-'+(queue?'queue':'tickets'),{
    status:route.kind,offset:route.offset,limit:PAGE_SIZE,
  });
  const {data,reload} = result;
  return <section className={desk?'pf-stack pcsf-support pcsf-tickets':'pf-stack'}>
    <div className="pf-line"><strong>{queue?'反馈受理':'我的反馈'}</strong>
      <button type="button" className="mat-link" onClick={()=>{
        if (!editing||window.confirm('刷新将放弃未提交的回复，确定继续？')) { edit(''); reload(); }
      }}>刷新记录</button>
    </div>
    <label className="mat-field">受理状态
      <select aria-label="受理状态" value={route.kind||''} onChange={e=>go({...route,offset:0,kind:e.target.value||undefined},true)}>
        <option value="">全部状态</option>
        {Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {data ? <>
      <small>共 {data.total} 条</small>
      {desk && !data.items.length && <p>暂无{queue?'待受理记录':'匹配的反馈'}</p>}
      {data.items.map(item=><details key={item.ticketId} className="pf-panel pf-ticket">
        <summary>
          <span>{categories[item.category]} · {receipt(item.ticketId)}<small>{stamp(item.createdAt)}</small></span>
          <strong>{statuses[item.status]}</strong>
        </summary>
        {item.source && <small>来自帮助 · {item.source}</small>}
        <p>{item.body}</p>
        {item.history.map(event=><div className="pf-event" key={event.revision}>
          <strong>{statuses[event.status]}</strong><small>{stamp(event.createdAt)}</small>
          {event.reply && <p>{event.reply}</p>}
        </div>)}
        {queue && item.status!=='resolved' && <Review auth={auth} ticket={item} reload={reload}
          busy={!!editing && editing!==item.ticketId} edit={edit} />}
      </details>)}
      <Pager route={route} go={go} total={data.total} />
    </> : <Pending {...result}/>}
  </section>;
}
