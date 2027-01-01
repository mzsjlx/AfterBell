import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import {ArrowLeft, ChevronRight, Circle, CircleCheck, Maximize2, Minimize2, Monitor, Settings, House, BookOpen, ClipboardCheck, History, ChartNoAxesCombined, MessageCircle, Rabbit} from 'lucide-react';
import type { Appearance } from './Appearance';
import type { User } from './auth';
import bell from './bell.svg';

// One same-document entry delegates browser Back to the in-memory route stack.
// Never serialize a route, identity, search or draft into the URL or history.
export function useDesktopBack(desktop: boolean, inside: boolean, back: () => void) {
  // Bind the browser entry to the lifetime of the task, not its CSS layout.
  // A resize can cross 1024 twice before a history traversal is delivered.
  const latest = useRef(back);
  const owned = useRef(false);
  useLayoutEffect(() => {
    latest.current = back;
    if (!inside || !desktop || owned.current) return;
    if (!history.state?.afterBellDesktop) history.pushState({afterBellDesktop:true}, '');
    owned.current = true;
  }, [desktop, inside, back]);
  useLayoutEffect(() => {
    if (!inside) return;
    function pop() {
      if (!owned.current || history.state?.afterBellDesktop) return;
      // Re-arm before attempting a guarded leave. Cancellation keeps both the
      // draft and the next Back press on this page.
      history.pushState({afterBellDesktop:true}, '');
      const modal = document.activeElement?.closest<HTMLDialogElement>('dialog[open]')
        ?? document.querySelector<HTMLDialogElement>('dialog[open]');
      if (!modal) latest.current();
      else if (modal.dispatchEvent(new Event('cancel',{cancelable:true}))) modal.close();
    }
    window.addEventListener('popstate',pop);
    return () => {
      window.removeEventListener('popstate',pop);
      if (owned.current && history.state?.afterBellDesktop) history.back();
      owned.current = false;
    };
  }, [inside]);
}

const PreviewCard = lazy(async()=>({default:(await import('./DesktopPreferences')).PreviewCard}));

// Keep the editing page mounted, even when previewing from inside a lesson.
// The miniature contains no live controls and never fetches account information.
export function DesktopAppearance({user,appearance,close,courses}:{
  user:User; appearance:Appearance; close:()=>void; courses:()=>void;
}) {
  const [theme,select] = useState(appearance.theme);
  const [large,zoom] = useState(false);
  const ref=useRef<HTMLDialogElement>(null);
  const teacher=user.active?.role==='teacher';
  useLayoutEffect(()=>{
    const modal=ref.current!;
    modal.showModal();
    return ()=>modal.close();
  },[]);
  return <dialog ref={ref} aria-label="个性化" className="pc-appearance" data-preview={theme}
    onCancel={event=>{event.preventDefault(); if (large) zoom(false); else close();}}>
    <header><button type="button" aria-label="返回" onClick={close}><ArrowLeft/>设置</button> / <strong>个性化</strong></header>
    <div className="pc-samples" data-large={large}>
      <div>
        <div className="pc-mini" inert aria-hidden="true">
          <div><strong><img src={bell} alt=""/>铃后</strong>
            <span><House/>首页</span><span><BookOpen/>我的课程</span>
            <span><ClipboardCheck/>{teacher?'我的资料':'我的作业'}</span>
            <span><History/>{teacher?'作业批阅':'往期小结'}</span>
            <span><ChartNoAxesCombined/>{teacher?'平时分台账':'我的学情'}</span>
            <span><MessageCircle/>消息</span><span><Rabbit/>小铃</span>
            <span><Settings/>设置</span><b>{user.name}</b>
          </div>
          <Suspense fallback={null}><PreviewCard user={user} studio={theme==='studio'}/></Suspense>
        </div>
        <footer>个人中心 · {theme==='sunny'?'晴日':'光序'}
          <button type="button" onClick={()=>zoom(!large)}>{large?<><Minimize2 size={17}/>收起大图</>:<>查看大图<Maximize2 size={17}/></>}</button>
        </footer>
      </div>
      <section hidden={large}>
        <h2>选择外观</h2>
        {(['sunny','studio'] as const).map(value=>{
          const sunny=value==='sunny', active=value===theme;
          return <button type="button" key={value} className="pc-swatch" aria-pressed={active}
            aria-label={sunny?'晴日':'光序'} onClick={()=>select(value)}>
            <i><span className="pet"/></i><span>{sunny?'晴日':'光序'}<small>{sunny?'奶油与暖杏':'瓷白与雾银'}</small></span>
            {active?<CircleCheck/>:<Circle/>}
          </button>;
        })}
        <p><Monitor size={17}/>{user.personal?'此设备上的师生端共用':'仅本次公共会话使用'}</p>
        <button className="pc-done" type="button" onClick={()=>{appearance.choose(theme);close();}}>完成</button>
        <button type="button" className="pc-preview-courses" onClick={()=>{close();courses();}}>查看全部课程<ChevronRight size={16}/></button>
      </section>
    </div>
  </dialog>;
}
