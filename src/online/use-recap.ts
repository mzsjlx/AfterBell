import { useEffect, useRef, useState } from 'react';
import { classKinds, useDraft, type Interact } from './activity';
import { requestKey, RequestFailure, type Controls } from './auth';
import { errorText, type Navigate } from './study';
import { summarise, type Tool } from './Interactions';
import type { Lesson } from './lesson';

export type RecapRoom = {
  lesson: Lesson; auth: Controls; accept:(data:Lesson)=>void; failed:(reason:unknown)=>boolean;
  go: Navigate; choose:(tool:Tool)=>void; active:Tool; teacher:boolean;
  saving:boolean; offline:boolean; interact: Interact; finishing:boolean; dismiss:()=>void;
};
type Intent = 'save' | 'finish' | 'practice' | 'only';
type Retry = { intent:Intent; phase:'recap'|'finish'; message:string; version:number };

// A retry reconciles the shared lesson first. Saving and finishing have distinct
// version guards and receipts; a lost finish response must never republish a recap.
export function useRecap(room:RecapRoom) {
  const {lesson,auth,accept,failed,go,choose,dismiss,active,finishing}=room;
  const [draft,set]=useDraft(lesson.id+':recap');
  const recap=lesson.activity.recap;
  const revision=recap?.revision ?? 0;
  const text=draft?.text ?? recap?.summary ?? '';
  const kind=draft?.kind || recap?.kind || lesson.kind || classKinds[0];
  const dirty=!!draft && (text.trim()!==recap?.summary || kind!==recap?.kind);
  const stale=dirty && draft.revision!==revision;
  const [review,open]=useState(false);
  const [retry,problem]=useState<Retry>();
  const [message,notify]=useState('');
  const [writing,pending]=useState(false);
  const request=useRef<AbortController|null>(null);
  const attempt=useRef<{signature:string;key:string}|undefined>(undefined);
  const saving=writing || room.saving || room.offline;
  useEffect(()=>()=>request.current?.abort(),[]);
  const edit=(content=text,category=kind,base=draft?.revision ?? revision)=>{
    set({text:content,kind:category,revision:base});
    notify('');
  };
  const generate=()=>{
    if (dirty && text.trim() && !window.confirm('重新生成会替换当前草稿，继续吗？')) return;
    edit(summarise(lesson),kind,revision);
    open(true);
  };
  useEffect(()=>{ if (!finishing) notify(''); },[finishing]);
  const inspect=()=>{
    if(active!=='recap') choose('recap');
    open(true);
  };
  function cancel() {
    if (writing) return;
    if (retry?.phase==='recap') inspect();
    problem(undefined);
    dismiss();
  }

  async function submit(intent:Intent) {
    if (request.current || saving) return;
    const controller=new AbortController();
    request.current=controller;
    const {signal}=controller;
    const lessonId=lesson.id;
    const finish=intent!=='save';
    const publish=(dirty || retry?.phase==='recap') && intent!=='only' && retry?.phase!=='finish';
    let phase:Retry['phase']=publish?'recap':'finish';
    let snapshot=lesson;
    const write=async(path:string,body:object)=>{
      const signature=JSON.stringify([path,body]);
      if (attempt.current?.signature!==signature) attempt.current={signature,key:requestKey()};
      const next=await auth.academic<Lesson>('/lessons/'+path,{lessonId,...body},signal,attempt.current.key);
      signal.throwIfAborted();
      if (next.id!==lessonId) throw Error('课堂不匹配');
      accept(next);
      attempt.current=undefined;
      return next;
    };
    const check=async()=>{
      const latest=await auth.academic<Lesson>('/lessons/detail',{lessonId},signal);
      signal.throwIfAborted();
      if (latest.id!==lessonId) throw Error('课堂不匹配');
      accept(latest);
      return latest;
    };
    const conflict=()=>{
      problem(undefined);
      inspect();
      dismiss();
    };
    pending(true);
    notify('');
    try {
      if (retry) snapshot=await check();
      let expectedVersion=retry?.version ?? lesson.version;
      if (publish) {
        const current=snapshot.activity.recap;
        if (!text.trim()) return conflict();
        if (current?.summary!==text.trim() || current.kind!==kind) {
          if (draft?.revision!==(current?.revision ?? 0)) return conflict();
          if (finish && snapshot.endedAt) {
            notify('课堂已经结束，请核对草稿后单独保存。');
            return conflict();
          }
          snapshot=await write('interact',{action:'recap',summary:text.trim(),kind,revision:draft.revision});
          // A replay can return a newer classroom snapshot than the original receipt.
          const saved=snapshot.activity.recap;
          if (saved?.summary!==text.trim() || saved.kind!==kind) return conflict();
        }
        expectedVersion++;
        set();
        open(false);
        notify('已保存 · 第 '+snapshot.activity.recap?.revision+' 版');
      }
      if (finish && !snapshot.endedAt) {
        phase='finish';
        // Changed counts or a different open round require explicit confirmation again.
        if (expectedVersion!==snapshot.version) {
          problem(undefined);
          notify('课堂已有更新，请核对后再下课。');
          return;
        }
        snapshot=await write('command',{command:'finish',version:snapshot.version});
      }
      problem(undefined);
      dismiss();
      if (intent==='practice' && snapshot.endedAt) {
        go({page:'compose',lessonId,groupId:lesson.groups.length===1?lesson.groups[0].id:undefined});
      }
    } catch (reason) {
      if (signal.aborted || failed(reason)) return;
      if (reason instanceof RequestFailure && reason.status===409) {
        try {
          const latest=await check();
          if (phase==='recap') return conflict();
          if (latest.endedAt) {
            problem(undefined);
            dismiss();
            return;
          }
          notify(errorText(reason));
          problem(undefined);
          return;
        } catch (e) { if (signal.aborted || failed(e)) return; }
      }
      problem({phase,intent,version:retry?.phase===phase?retry.version:snapshot.version,message:errorText(reason)});
    } finally {
      request.current=null;
      if (!signal.aborted) pending(false);
    }
  }
  return {text,kind,revision,dirty,stale,review,open,edit,generate,submit,retry,cancel,writing,saving,message,
    acceptLatest:()=>set(),keep:()=>edit(text,kind,revision),hasDraft:!!draft,
    dialog:!!retry || finishing};
}
export type RecapState = ReturnType<typeof useRecap>;
