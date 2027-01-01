import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, RotateCcw } from 'lucide-react';
import type { Controls } from './auth';
import { useAcademic, type Group, type Navigate, type Roster, type Route, type Student } from './study';
import { PAGE_SIZE, Pending, SearchField } from './StudyTools';
import { DesktopMemberProfile } from './DesktopMemberProfile';
import './desktop-members.css';

type Props = { auth: Controls; go: Navigate; route: Route; courseHeader?: HTMLDivElement | null };
const bands = ['60 以下', '60–69', '70–79', '80–89', '90 及以上'];

function Pages({ route, go, total }: Pick<Props, 'route'|'go'> & {total: number}) {
  const size = route.limit || PAGE_SIZE;
  const pages = Math.ceil(total / size);
  const current = Math.floor((route.offset || 0) / size);
  const start = Math.max(0, Math.min(current - 2, pages - 5));
  const jump = (index: number) => go({...route, offset: index * size, memberId: undefined}, true);
  return <footer className="pcm-pages">
    <span>共 {total} 人</span>
    <select aria-label="每页人数" value={size} onChange={e=>go({...route,limit:Number(e.target.value),offset:0,memberId:undefined},true)}>
      {[3,12,24,48].map(n=><option key={n} value={n}>每页 {n} 人</option>)}
    </select>
    {pages>1 && <nav aria-label="成员分页">
      <button type="button" aria-label="上一页" disabled={!current} onClick={()=>jump(current-1)}><ChevronLeft size={16}/></button>
      {Array.from({length:Math.min(5,pages)},(_,i)=>start+i).map(i=>
        <button key={i} type="button" aria-label={'第 '+(i+1)+' 页'} aria-current={i===current?'page':undefined} onClick={()=>jump(i)}>{i+1}</button>)}
      <button type="button" aria-label="下一页" disabled={current+1>=pages} onClick={()=>jump(current+1)}><ChevronRight size={16}/></button>
    </nav>}
  </footer>;
}

function List({auth, go, route, group}: Props & {group: Group}) {
  const {q, sort, classId, band, memberId, offset=0, limit=PAGE_SIZE} = route;
  const groupId = group.id;
  const result = useAcademic<Roster>(auth,'members',{groupId, q, sort, classId, band, offset, limit, metrics:true});
  const {data} = result;
  const selected = data?.items.find(s=>s.memberId===memberId);
  const rows = useRef<HTMLDivElement>(null);
  const filtered = !!(q || classId || band!=null);
  const change = (partial: Partial<Route>)=>go({...route,...partial,offset:0,memberId:undefined},true);
  const clear = ()=>change({q:undefined,classId:undefined,band:undefined});
  const select = (id?: string)=>go({...route,memberId:id},true);
  useEffect(()=>{
    if (!data) return;
    // Enrollments can change while the teacher is on a detail page.
    if (offset && offset>=data.total) {
      go({...route,offset:Math.max(0,Math.ceil(data.total/limit)-1)*limit,memberId:undefined},true);
    } else if (memberId && !selected) select();
  },[data,offset,limit,memberId,selected]);
  useEffect(()=>{
    const list = rows.current;
    const item = list?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (!list || !item) return;
    if (item.offsetTop<list.scrollTop || item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop = item.offsetTop;
  },[selected]);
  return <section className="pc-members">
    <div className="pcm-heading">
      <h2>班级成员</h2>
      {data && <span>{data.total} 人</span>}
      {data && band==null && data.average!=null && <small>均分 {data.average}</small>}
      <button type="button" className="pcm-rules" onClick={()=>go({page:'ledger',groupId,ledgerTab:'rules'})}>评分构成</button>
      {group.canPublish && <button type="button" className="pcm-export" disabled={!data?.total || auth.busy}
        onClick={()=>go({page:'ledger',groupId,gradeExport:true,q,classId,band,gradeOrder:sort||'number'})}>
        <Download size={18}/>导出
      </button>}
    </div>
    <div className="pcm-tools">
      <SearchField route={route} go={next=>change({q:next.q})} label="搜索姓名或学号"/>
      <select aria-label="筛选分数段" value={band??''}
        onChange={e=>change({band:e.target.value===''?undefined:Number(e.target.value)})}>
        <option value="">全部分数段</option>
        {bands.map((label,i)=><option key={i} value={i}>{label} · {data?.bands?.[i]??'—'} 人</option>)}
      </select>
      <select aria-label="成员排序" value={sort || 'number'}
        onChange={e=>change({sort:e.target.value as Route['sort']})}>
        <option value="number">学号升序</option><option value="name">姓名升序</option>
      </select>
      {(!!data?.classes.length || classId) && <select aria-label="筛选行政班" value={classId || ''}
        onChange={e=>change({classId:e.target.value||undefined,band:undefined})}>
        <option value="">全部行政班</option>
        {data?.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}
      {filtered && !!data?.total && <button type="button" className="pcm-reset" onClick={clear}><RotateCcw size={15}/>清除筛选</button>}
    </div>
    {!data ? <Pending {...result}/> : <div className="pcm-split" data-preview={!!selected}>
      <section className="pcm-list" aria-label="学生名单">
        {!!data.total && <div className="pcm-line pcm-label"><span>学生</span><span>出勤</span><span>课堂加分</span><span>总评</span></div>}
        <div className="pcm-rows" key={JSON.stringify([offset,q,classId,sort,limit,band])} ref={rows}>
          {data.items.map(s=><button key={s.memberId} type="button" className="pcm-line pcm-person"
            aria-pressed={selected===s} onClick={()=>select(s.memberId)}>
            <span><b>{s.name}</b><small>{s.number}</small></span>
            <span>{s.meetings ? s.attended+'/'+s.meetings : '—'}</span>
            <span>{s.bonus==null ? '—' : (s.bonus>0?'+':'')+s.bonus}</span>
            <strong>{s.released??'—'}</strong>
          </button>)}
          {!data.total && <div className="pcm-empty" role="status">
            <i className="pet" aria-hidden="true"/>
            <h3>{filtered?'没有匹配的成员':'暂无成员'}</h3>
            {filtered && <button type="button" onClick={clear}>清除筛选</button>}
          </div>}
        </div>
        <Pages route={route} go={go} total={data.total}/>
      </section>
      {selected && <section className="pcm-preview" aria-label="成员预览">
        <DesktopMemberProfile key={selected.memberId} {...{auth,go,route,group}} student={selected} preview onClose={()=>select()}/>
      </section>}
    </div>}
  </section>;
}

function Individual({auth,go,route,group}: Props & {group: Group}) {
  const result=useAcademic<Student>(auth,'member',{groupId:group.id,memberId:route.memberId});
  if (!result.data) return <Pending {...result}/>;
  return <DesktopMemberProfile key={result.data.memberId} {...{auth,go,route,group}} student={result.data}/>;
}

export default function DesktopMembers(props: Props) {
  const {auth,route,courseHeader}=props;
  const detail=useAcademic<Group>(auth,'detail',{groupId:route.groupId});
  const group=detail.data;
  if (!group) return <Pending {...detail}/>;
  return <>
    {courseHeader && createPortal(<><span>我的课程</span><span title={group.name+' · '+group.room}>{group.groupName}</span></>,courseHeader)}
    {route.page==='student' ? <Individual {...props} group={group}/> : <List {...props} group={group}/>}
  </>;
}
