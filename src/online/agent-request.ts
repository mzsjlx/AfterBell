import { useEffect, useRef, useState } from 'react';
import { requestKey, type Controls } from './auth';
import { errorText } from './study';
import type { components } from './generated/api';

export type Group={id:string;course:string;name:string;canPublish:boolean};
export type Context={mode:string;remaining:number;groups:Group[];tools:{name:string;level:string;title:string}[]};
type Ref={materialId?:string;revision?:number;lessonId?:string;recipientId?:string;questionId?:string};
export type Run=Omit<components['schemas']['AgentRunDto'],'source'> & {source:Ref};
const endpoint=(action:string)=>'/agent/'+action;

// Both entry points share deduplication, cancellation and late-result handling.
export function useAgentRequest(auth:Controls,fail:(error:string)=>void,onFinish:()=>void) {
  const [busy,wait]=useState(false);
  const key=useRef<{hash:string;id:string}|undefined>(undefined);
  const pending=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function start(body:Ref & {groupId:string;prompt:string;kind:string},done:(value:Run)=>void) {
    if (pending.current) return;
    const hash=JSON.stringify(body);
    if (key.current?.hash!==hash) key.current={id:requestKey(),hash};
    const request=key.current.id;
    const ctrl=new AbortController();
    pending.current=ctrl;
    wait(true);fail('');
    try {
      let value=await auth.academic<Run>(endpoint('start'),body,ctrl.signal,request);
      while (value.state==='running' && !ctrl.signal.aborted) {
        await new Promise(done=>window.setTimeout(done,900));
        value=await auth.academic<Run>(endpoint('result'),{id:value.id},ctrl.signal);
      }
      if (!ctrl.signal.aborted) {
        done(value);key.current=undefined;
      }
    } catch (e) { if (!ctrl.signal.aborted) fail(errorText(e)); }
    finally { if (pending.current===ctrl) {pending.current=undefined;wait(false);onFinish();} }
  }
  async function cancel() {
    const id=key.current?.id;
    const ctrl=pending.current;
    if (!id || !ctrl) return;
    const current=()=>pending.current===ctrl && key.current?.id===id && !ctrl.signal.aborted;
    try {
      await auth.academic(endpoint('cancel'),{requestKey:id});
      if (!current()) return;
      ctrl.abort();key.current=undefined;
      auth.notify('已停止等待，可在历史中查看最终状态');
    } catch(e) { if (current()) fail(errorText(e)); }
  }
  return {busy,start,cancel};
}
