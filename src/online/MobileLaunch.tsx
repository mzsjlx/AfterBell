import {useState} from 'react';
import {Check} from 'lucide-react';
import type {Controls} from './auth';
import {classKinds} from './activity';
import type {Lesson} from './lesson';
import {useCourseRows} from './desktop-catalog-data';
import {errorText,useMutation,type Group,type Navigate} from './study';
import {PaperSheet} from './MobilePaperUI';
import {Pending} from './StudyTools';
import './mobile-classroom.css';

export function MobileLaunch({auth,group,go,close}:{auth:Controls;group:Group;go:Navigate;close:()=>void}) {
  const result=useCourseRows(auth,true);
  const {saving,write}=useMutation(auth);
  const [selected,choose]=useState([group.id]);
  const [kind,change]=useState(classKinds[0]);
  const [problem,report]=useState('');
  const classes=result.data?.items.filter(g=>g.offeringId===group.offeringId) ?? [];
  const groupIds=classes.filter(g=>selected.includes(g.id)).map(g=>g.id);
  const confirm=()=>{
    if (!groupIds.length || saving) return;
    report('');
    void write<Lesson>('/lessons/start',{groupIds,kind},lesson=>{
      close();
      go({page:'lesson',lessonId:lesson.id});
    },reason=>report(errorText(reason)));
  };
  return <PaperSheet title={group.name} dismiss={close} disabled={saving} kind="lesson-start">
    {!result.data?<Pending {...result}/>:!classes.length ? <p>当前学期没有可开的班级</p>:<>
      <label className="launch-type">课堂类型
        <select value={kind} aria-label="课堂类型" disabled={saving} onChange={e=>change(e.target.value)}>
          {classKinds.map(k=><option key={k}>{k}</option>)}
        </select>
      </label>
      <div className="launch-label">授课班级<span>已选 {groupIds.length} 班</span></div>
      <div className="launch-choices" role="group" aria-label="授课班级">
        {classes.map(g=>{
          const checked=selected.includes(g.id);
          return <label key={g.id}>
            <input type="checkbox" aria-label={g.groupName} checked={checked} disabled={saving || (!checked && groupIds.length>=20)}
              onChange={()=>choose(checked?selected.filter(id=>id!==g.id):[...selected,g.id])}/>
            <i>{checked && <Check size={14} strokeWidth={3}/>}</i>
            <span>{g.groupName}</span><small>{g.memberCount} 人</small>
          </label>;
        })}
      </div>
      {problem && <p role="alert">{problem}</p>}
      <button type="button" className="lesson-primary" disabled={!groupIds.length||saving} onClick={confirm}>
        {saving?'开课中…':'确认开课'}
      </button>
    </>}
  </PaperSheet>;
}
