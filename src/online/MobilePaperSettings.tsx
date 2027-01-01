import { useState } from 'react';
import { Check, Minus, Pencil, Plus, X } from 'lucide-react';
import { MobileMaterialList } from './MobileMaterialList';
import { LessonSource, Picker } from './PaperSources';
import { PaperSheet, PaperSteps } from './MobilePaperUI';
import { stamp } from './MaterialTools';
import type { LessonList } from './lesson';
import type { MaterialItem } from './material-api';
import { Pending } from './StudyTools';
import { useAcademic, type MaterialRef } from './study';
import { paperTypes, type PaperType, type TeacherProps } from './teacher-paper';

const labels = {choice:'选择题', blank:'填空题', text:'简答题'};
export type Counts = Record<keyof typeof labels,number>;
export type Settings = TeacherProps & {
  counts:Counts; setCounts:(next:Counts)=>void; total:number;
  materials:MaterialRef[]; replace:(next:MaterialRef[])=>void; names?:MaterialItem[];
  lessonId?:string; link:(id?:string)=>void;
  title:string; setTitle:(value:string)=>void; focus:string; setFocus:(value:string)=>void;
  due:string; setDue:(value:string)=>void; minutes:string; setMinutes:(value:string)=>void;
  type:PaperType; setType:(type:PaperType)=>void; extension:boolean; toggle:()=>void;
  busy:boolean; error:string; existing:boolean; dismiss:()=>void; generate:()=>void; manual:()=>void;
};

export function History({auth,route,link}: Pick<Settings,'auth'|'route'|'link'>) {
  const [offset, move]=useState(0);
  const result=useAcademic<LessonList>(auth,'/lessons/list',{groupId:route.groupId, history:true,offset,limit:10});
  if (!result.data) return <Pending {...result}/>;
  const {items,total}=result.data;
  return <div className="mp-history">
    {!total && <p>暂无已结束的课堂</p>}
    {items.map(item=><button type="button" key={item.id} onClick={()=>link(item.id)}>
      {item.groups[0].name} · {item.groups.map(g=>g.groupName).join('、')}<small>{stamp(item.startedAt)}</small>
    </button>)}
    <div className="mp-tools">
      {!!offset && <button type="button" onClick={()=>move(offset-10)}>上一页</button>}
      {offset+items.length<total && <button type="button" onClick={()=>move(offset+10)}>下一页</button>}
    </div>
  </div>;
}

export function MobilePaperSettings(props:Settings) {
  const {auth,route,previousRoute,onAppearance,counts,setCounts,total,materials,replace,names,lessonId,link,
    title,setTitle,focus,setFocus,due,setDue,minutes,setMinutes,type,setType,extension,toggle,
    busy,error,existing,dismiss,generate,manual}=props;
  const [pick,open]=useState<'lesson'|'materials'|'topic'>();
  const heading=lessonId?'课后巩固':materials.length?'从资料出题':'新建练习';
  return <>
    {!existing && previousRoute?.page==='materials' && onAppearance &&
      <div inert aria-hidden="true"><MobileMaterialList {...props} route={previousRoute} onAppearance={onAppearance} backdrop/></div>}
    <PaperSheet title={heading} kind="mp-config" dismiss={dismiss} disabled={busy}>
      <PaperSteps active={1}/>
      <fieldset className="mp-form" disabled={busy}>
        <div className="mp-materials">
          {materials.map((m,i)=><button key={m.id} type="button" className="mp-ref"
            aria-label={'移除 '+(names?.[i]?.title || '资料 '+(i+1))} title={names?.[i]?.title}
            onClick={()=>replace(materials.filter(item=>item.id!==m.id))}>
            <span>{names?.[i]?.title || '资料 '+(i+1)}</span><X size={13}/></button>)}
          <button type="button" onClick={()=>open('materials')}><Plus size={13}/>{materials.length?'合并资料':'选择资料'}</button>
          <button type="button" className="mp-alternate" onClick={existing?dismiss:manual}>{existing?'返回审题':'手动命题'}</button>
        </div>
        {lessonId && <div className="mp-linked">
          <LessonSource auth={auth} lessonId={lessonId}/>
          <button type="button" onClick={()=>link()}>取消关联</button>
        </div>}
        <div className="mp-toggle mp-source"><span>来源</span>
          <button type="button" aria-pressed={!lessonId && !!materials.length}
            onClick={()=>{if(!materials.length) open('topic'); else link();}}>资料专题</button>
          <button type="button" aria-pressed={!!lessonId} onClick={()=>open('lesson')}>课后巩固</button>
        </div>
        <div className="mp-toggle"><span>类型</span>
          {(Object.keys(paperTypes) as PaperType[]).map(key=><button key={key} type="button"
            aria-pressed={type===key} onClick={()=>setType(key)}>{paperTypes[key]}</button>)}
        </div>
        <div className="mp-fields">
          <label>标题<input aria-label="试卷标题" placeholder="输入练习名称" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
          <label>截止<span className="mp-date">{due.replace('T',' ') || '发放时设置'}
            <input aria-label="默认截止时间" type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}
              onClick={e=>e.currentTarget.showPicker?.()}/></span></label>
          <label>时长<input type="number" aria-label="作答时长" min="0" max="1440" inputMode="numeric"
            placeholder="不限时" value={minutes==='0'?'':minutes} onChange={e=>setMinutes(e.target.value)}/>
            {!!Number(minutes) && <span>分钟</span>}</label>
        </div>
        {(Object.keys(labels) as (keyof Counts)[]).map(key=>{
          const name=labels[key], value=counts[key];
          const adjust=(next:number)=>setCounts({...counts,[key]:Math.max(0,Math.min(50-total+value,Math.trunc(next)))});
          return <div key={key} className="mp-stepper"><span>{name}</span>
            <button type="button" aria-label={'减少'+name} disabled={!value} onClick={()=>adjust(value-1)}><Minus size={14}/></button>
            <input type="number" min="0" max="50" inputMode="numeric" aria-label={name+'题量'} value={value}
              onFocus={e=>e.target.select()} onChange={e=>adjust(+e.target.value)}/>
            <button type="button" aria-label={'增加'+name} disabled={total>=50} onClick={()=>adjust(value+1)}><Plus size={14}/></button>
          </div>;
        })}
        <input className="mp-focus" aria-label="命题重点" maxLength={500} value={focus}
          placeholder="补充命题侧重点（选填）" onChange={e=>setFocus(e.target.value)}/>
        {error && <p role="alert" className="ls-warning">{error}</p>}
        <div className="mp-create">
          <button type="button" className="mp-primary" title="按本地模板生成，请逐题核对" disabled={!total} onClick={generate}>
            <Pencil size={14}/>{existing?'重新生成':'生成'} {total} 题</button>
          <button type="button" aria-label="选做拓展" aria-pressed={extension} onClick={toggle}>{extension && <Check size={14}/>}拓展</button>
        </div>
      </fieldset>
      {pick && <PaperSheet title={pick==='lesson'?'选择课堂':'选择资料'} dismiss={()=>open(undefined)}>
        {pick==='lesson'?<History auth={auth} route={route} link={id=>{link(id);open(undefined);}}/>:
          <Picker auth={auth} groupId={route.groupId} items={materials} replace={items=>{
            if (pick==='topic' && items.length) link();
            replace(items);
          }}/>}
        <button type="button" className="mp-primary" onClick={()=>open(undefined)}>完成</button>
      </PaperSheet>}
    </PaperSheet>
  </>;
}
