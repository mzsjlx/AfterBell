import {useCallback, useEffect, useRef, useState} from 'react';
import type {Controls} from './auth';
import {errorText, type Catalog, type Group} from './study';

// Weekday order and server pagination do not align with a calendar week.
// Read only this user's enrollments (or approved timetable) before filtering by date or teacher.
export function useCourseRows(auth:Controls, calendar:boolean, termId?:string, all=false) {
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<{key:string;data?:Catalog;error?:string}>();
  const request=useRef(auth.academic);
  request.current=auth.academic;
  const key=JSON.stringify([calendar,termId,all,retry]);
  const reload=useCallback(()=>setRetry(n=>n+1),[]);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const load=async()=>{
      const action=calendar?'schedule':'catalog';
      const read=(id?:string,offset=0)=>request.current<Catalog>(action,{termId:id,offset,limit:100},signal);
      const first=await read(termId);
      const groups=new Map<string,Group>();
      const ids=all ? first.terms.map(t=>t.id) : first.termId ? [first.termId] : [];
      for (const id of ids) {
        for (let offset=0; !signal.aborted;) {
          const page=!offset && id===first.termId ? first : await read(id,offset);
          for(const g of page.items) if(g.termId===id && (!calendar || g.status==='approved')) groups.set(g.id,g);
          offset+=page.items.length;
          if(!page.items.length || offset>=page.total) break;
        }
      }
      if(!signal.aborted) setState({key,data:{...first,items:[...groups.values()],total:groups.size}});
    };
    load().catch(e=>{if(!signal.aborted) setState({key,error:errorText(e)});});
    return ()=>controller.abort();
  },[calendar,termId,all,key]);
  return {data:state?.key===key?state.data:undefined,error:state?.key===key?state.error:undefined,reload};
}

export function matchesCourse(g:Group,q?:string) {
  return !q || [g.name,g.groupName,g.code,...g.teacherNames].join(' ').toLowerCase().includes(q.toLowerCase());
}
