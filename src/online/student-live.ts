import {useEffect, useRef, useState} from 'react';
import type {Controls} from './auth';
import {useLessons, type Lesson, type LessonSummary} from './lesson';
import type {Navigate, Route} from './study';

// The list is shared by the hero, timeline and return bar. A version-zero
// watch reads the viewer's own attendance without extending a shared login.
export function useStudentLive(auth:Controls, go:Navigate, selected?:string) {
  const live=useLessons(auth);
  const [snapshot,setSnapshot]=useState<Lesson>();
  const read=useRef(auth.academic);
  read.current=auth.academic;
  const rooms=live.offline || live.error ? [] : live.list?.items ?? [];
  const current=rooms.find(room=>room.id===selected) ?? rooms[0];
  const detail=current && snapshot?.id===current.id && snapshot.version>=current.version ? snapshot : undefined;
  useEffect(()=>{
    if (!current || detail) {
      if (!current) setSnapshot(undefined);
      return;
    }
    const ctrl=new AbortController();
    read.current<Lesson>('/lessons/watch',{lessonId:current.id,version:0},ctrl.signal).then(next=>{
      if (!ctrl.signal.aborted && next.id===current.id && next.version>=current.version) setSnapshot(next);
    },()=>{ /* Hide stale status. A fresh list retries on the next poll. */ });
    return ()=>ctrl.abort();
  },[current,detail]);
  const active=detail?.endedAt ? undefined : current;
  const signed=detail?.status==='present';
  const rounds=signed ? detail.activity.rounds.filter(r=>!r.closedAt) : [];
  const hand=rounds.some(r=>r.kind==='hand' && r.responses[0]?.status==='approved');
  const quiz=rounds.some(r=>r.kind==='quiz' && !r.responses.length);
  const status=hand?'老师已同意你的抢答':quiz?'收到随堂快答问题':signed?'授课中 · 已签到':
    detail?.status==='pending'?'授课中 · 补签待审':active?.expiresAt && detail?.expiresAt?'签到进行中':'正在上课';
  const tool:Route['lessonTool']=hand?'hand':quiz?'quiz':'attendance';
  function enter(room:LessonSummary) {
    go({page:'lesson',lessonId:room.id,lessonTool:room.id===active?.id?tool:'attendance'});
  }
  return {rooms,active,status,enter,signed,disconnected:!!live.error || live.offline,
    action:hand?'去发言':quiz?'去快答':signed?'回到课堂':'进入课堂',
    roomFor:(id:string)=>rooms.find(r=>r.id!== (detail?.endedAt ? detail.id : undefined) && r.groups.some(g=>g.id===id)),
    reload:live.reload};
}
