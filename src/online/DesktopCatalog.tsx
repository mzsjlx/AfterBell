import {createPortal} from 'react-dom';
import {BookOpen, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, List, Plus, Search} from 'lucide-react';
import {useAcademic, type Catalog, type Navigate, type Route} from './study';
import type {Controls,User} from './auth';
import {PAGE_SIZE, Pending, SearchField} from './StudyTools';
import {DesktopTeacherCourses} from './DesktopTeacherCourses';
import {CourseSchedule, StudentShelf} from './DesktopCourseShelf';
import {matchesCourse, useCourseRows} from './desktop-catalog-data';
import './desktop-catalog.css';

type Page = {route:Route;go:Navigate};
type Props = Page & {auth:Controls;user:User;openProfile:()=>void;courseHeader?:HTMLDivElement|null};
type Result = {data?:Catalog;error?:string;reload:()=>void};

export default function DesktopCatalog(props:Props) {
  return props.user.active?.role==='teacher' && props.route.page==='courses' ?
    <Teaching {...props}/> : <Enrolled {...props}/>;
}
function Teaching(props:Props) {
  const {route,auth}=props;
  const result=useAcademic<Catalog>(auth,'catalog',{termId:route.termId,q:route.q,
    agenda:true,offeringId:route.offeringId,offset:route.offset,limit:PAGE_SIZE});
  return <CatalogPage {...props} result={result}/>;
}
function Enrolled(props:Props) {
  const {route,auth}=props;
  const calendar=route.page==='schedule';
  const result=useCourseRows(auth,calendar,route.termId,!calendar && route.courseAll);
  return <CatalogPage {...props} result={result}/>;
}
function Pages({route,go,limit,total,unit}:{limit:number;total:number;unit:string}&Page) {
  const offset=route.offset||0;
  const page=Math.floor(offset/limit);
  const pages=Math.ceil(total/limit);
  const start=Math.max(0,Math.min(page-2,pages-5));
  const jump=(n:number)=>go({...route,offset:n*limit},true);
  if (!total || total<=limit && !offset) return null;
  return <div className="pcc-pages">
    <span>第 {Math.min(offset+1,total)}–{Math.min(offset+limit,total)} {unit}，共 {total} {unit}</span>
    <button type="button" aria-label="上一页" disabled={!page} onClick={()=>jump(page-1)}><ChevronLeft/></button>
    {Array.from({length:Math.min(pages,5)},(_,i)=>i+start).map(n=>
      <button type="button" key={n} aria-label={'第 '+(n+1)+' 页'} aria-current={page===n?'page':undefined}
        onClick={()=>jump(n)}>{n+1}</button>)}
    <button type="button" aria-label="下一页" disabled={page+1>=pages} onClick={()=>jump(page+1)}><ChevronRight/></button>
  </div>;
}

function CatalogPage({route,go,auth,user,result,courseHeader,openProfile}:Props & {result:Result}) {
  const {data}=result;
  const calendar=route.page==='schedule';
  const teacher=user.active?.role==='teacher';
  const agenda=teacher && !calendar;
  const all=!calendar && !teacher && route.courseAll;
  const rows=agenda ? data?.items??[] : data?.items.filter(g=>matchesCourse(g,route.q))??[];
  const total=agenda ? data?.total||0 : rows.length;
  const offset=route.offset||0;
  const limit=agenda ? PAGE_SIZE : 8;
  const change=(values:Partial<Route>)=>go({...route,offeringId:undefined,courseSearch:undefined,offset:0,...values},true);
  const changeTerm=(id:string)=>change({termId:id==='all'?undefined:id,courseAll:id==='all',courseDay:undefined});
  const term=data?.terms.find(t=>t.id===data.termId);
  const termMenu=(label:string)=><label className="pcc-term">
    <select aria-label={label} value={label==='切换学期'?'':all?'all':data?.termId||''} onChange={e=>changeTerm(e.target.value)}>
      {(label==='切换学期'||!data?.termId) && <option value="" disabled>{label}</option>}
      {data?.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      {!teacher && !calendar && <option value="all">全部学期</option>}
    </select><ChevronDown/>
  </label>;
  const open=()=>go({page:teacher?'create':'enroll',termId:data?.termId || undefined});
  const empty=!!data && !total && !route.q && !route.offeringId && !offset;
  const search=<SearchField route={route} go={next=>change({q:next.q})} label="搜索课程"
    placeholder={teacher?'搜索课程或班级':'搜索课程或老师'}/>;
  const mode=calendar ? 'schedule' : route.courseView==='list' && !teacher ? 'list' : 'shelf';
  return <div className="pc-catalog" data-view={mode}>
    {courseHeader && createPortal(<>
      {agenda && data && termMenu('选择学期')}
      {!teacher && !calendar && !!total && <span className="pcc-count">{total} 门</span>}
      {!empty && search}
    </>,courseHeader)}
    <div className="pcc-tools" data-empty={empty}>
      {empty && !agenda && data && termMenu('选择学期')}
      {(!empty || calendar || agenda) && <div className="pcc-modes">
        <button type="button" aria-pressed={mode==='shelf'} onClick={()=>{if(mode!=='shelf')
          change({page:'courses',courseView:undefined,courseAll:all});}}>
          <BookOpen/>{teacher?'授课':'书架'}</button>
        {!teacher && <button type="button" aria-pressed={mode==='list'}
          onClick={()=>change({page:'courses',courseView:'list',courseAll:all})}><List/>列表</button>}
        <button type="button" aria-pressed={calendar} onClick={()=>{if(!calendar)
          change({page:'schedule',courseAll:false,courseView:'week'});}}><CalendarDays/>课表</button>
      </div>}
      <div className="pcc-options">
        {empty && search}
        {empty && !calendar && !teacher && <button type="button" aria-label="课表" title="课表"
          onClick={()=>change({page:'schedule',courseAll:false,courseView:'week'})}><CalendarDays/></button>}
        {!empty && !agenda && data && termMenu('选择学期')}
        <button type="button" className="pcc-add" onClick={open}><Plus/>{teacher?'创建课程':'加入课程'}</button>
      </div>
    </div>
    {!data ? <Pending {...result}/> :
      !total || agenda && !rows.length ? <section className="pcc-blank">
        {route.q || route.offeringId || offset ? <>
          <Search size={38}/><h2>{route.q?'没有匹配的课程':'未找到课程'}</h2>
          <button type="button" onClick={()=>change({q:undefined})}>{route.q?'清除搜索':'返回全部课程'}</button>
        </> : <>
          <i className="pet" aria-hidden="true"/>
          <h2>{calendar?'本学期暂无排课':all?'暂无课程':'这学期还没有课程'}</h2>
          <p>{calendar?'可在课程中查看教学班和审核进度。':'可以切换学期，或确认当前登录的账号。'}</p>
          <div><button type="button" onClick={openProfile}>查看账号</button>
            {calendar?<button type="button" onClick={()=>change({page:'courses'})}>查看课程</button>:
              data.terms.length>1 ? termMenu('切换学期') :
                <button type="button" onClick={result.reload}>刷新课程</button>}</div>
        </>}
      </section> :
      calendar ? term && <CourseSchedule {...{go,route,term,rows,teacher}}/> :
        agenda ? <DesktopTeacherCourses {...{auth,go,route,data}} teacherName={user.name}/> :
          <StudentShelf {...{go,route,rows,offset,limit}}/>}
    {!calendar && <Pages {...{go,route,total,limit}} unit={teacher?'个教学班':'门'}/>}
  </div>;
}
