import {useCallback, useEffect, useRef, useState} from 'react';
import type {Controls} from './auth';
import {errorText, type Catalog, type Group, type Term} from './study';

// School dates use the Shanghai civil calendar even if the student travels.
export function schoolClock() {
  const local = new Date(Date.now()+8*3600000);
  return {today:local.toISOString().slice(0,10), minute:local.getUTCHours()*60+local.getUTCMinutes()};
}
export function shiftDay(day:string, distance:number) {
  return new Date(Date.parse(day+'T00:00:00Z')+distance*86400000).toISOString().slice(0,10);
}
export const weekday = (day:string) => new Date(day+'T00:00:00Z').getUTCDay() || 7;
export const monthDay = (day:string) => Number(day.slice(5,7))+'月'+Number(day.slice(-2))+'日';

type School = {groups:Group[]; term?:Term};
export function scheduledOn(g:Group, day:string, term?:Term) {
  if (!term || day<term.startsOn || day>term.endsOn) return false;
  // An explicit lecture overrides the usual slot in its week, not other weeks.
  if (g.lectureOn && shiftDay(g.lectureOn,1-weekday(g.lectureOn))===shiftDay(day,1-weekday(day))) {
    return day===g.lectureOn;
  }
  return g.weekday===weekday(day);
}

export function nextClass({groups,term}: School, today:string, minute:number) {
  if (!term) return;
  const candidates:{group:Group; day:string}[]=[];
  for (const group of groups) {
    let day = group.nextOn;
    if (!day || day<today || day>term.endsOn) continue;
    if (day===today && group.endMin<=minute) {
      const nextWeek=shiftDay(today,7-weekday(today)+group.weekday);
      day=nextWeek;
    }
    if (day<=term.endsOn) candidates.push({group,day});
  }
  return candidates.sort((a,b)=>a.day.localeCompare(b.day)||a.group.startMin-b.group.startMin)[0];
}

export function useSchoolSchedule(auth:Controls) {
  const [clock,tick] = useState(schoolClock);
  const [school,setSchool] = useState<School>();
  const [error,fail] = useState('');
  const [retry,refresh] = useState(0);
  const read = useRef(auth.academic);
  read.current = auth.academic;
  const reload = useCallback(()=>refresh(n=>n+1),[]);
  useEffect(()=>{
    const update=()=>tick(schoolClock());
    const resume=()=>{if (!document.hidden) {update();reload();}};
    const interval=window.setInterval(update,30000);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    return ()=>{
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',resume);
    };
  },[reload]);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    async function load() {
      // The schedule is ordered by weekday, so one page cannot answer a day query.
      const groups=new Map<string,Group>();
      let term:Term|undefined;
      let offset=0;
      for (;;) {
        const data:Catalog=await read.current<Catalog>('schedule',{termId:term?.id,limit:100,offset},signal);
        if (signal.aborted) return;
        if (!offset) term=data.terms.find(t=>t.id===data.termId && t.current);
        for (const group of data.items) {
          if (group.termId===term?.id && group.status==='approved') groups.set(group.id,group);
        }
        offset+=data.items.length;
        if (!term || offset>=data.total || !data.items.length) break;
      }
      setSchool({term,groups:[...groups.values()]});
    }
    fail('');
    load().catch(e=>{if (!signal.aborted) {setSchool(undefined);fail(errorText(e));}});
    return ()=>controller.abort();
  },[clock.today,retry]);
  return {...clock,school,error,reload};
}
