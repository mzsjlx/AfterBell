import {useEffect,useRef} from 'react';

// Do not poll on layout changes. A short list can still be refreshed with an upward swipe.
export function useMobileEnd(load:()=>void,enabled=true) {
  const last=useRef(0);
  const next=useRef(load);
  next.current=load;
  useEffect(()=>{
    if (!enabled) return;
    const body=document.querySelector<HTMLElement>('.fusion-mobile .account-body');
    if (!body) return;
    // Top-level tabs scroll inside the dock shell. Nested routes scroll the document.
    const scroller=body.closest('[data-dock="true"]') ? body : document.scrollingElement ?? document.documentElement;
    const target=scroller===body ? body : window;
    let previous=scroller.scrollTop,touch:number|undefined;
    const nearEnd=()=>scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<54;
    function run(){
      if (!nearEnd() || Date.now()-last.current<1600 || document.querySelector('dialog[open], [data-paper-leave], [data-draft]') ||
        document.activeElement?.matches('textarea,input,select,[contenteditable=true]')) return;
      last.current=Date.now();
      next.current();
    }
    function scroll(){
      if(scroller.scrollTop>previous) run();
      previous=scroller.scrollTop;
    }
    function begin(e:TouchEvent){touch=e.touches.length===1 && nearEnd()?e.touches[0].clientY:undefined;}
    function end(e:TouchEvent){if(touch!==undefined && touch-e.changedTouches[0]?.clientY>54)run();touch=undefined;}
    function wheel(e:WheelEvent){if(e.deltaY>20 && !e.ctrlKey && nearEnd())run();}
    target.addEventListener('scroll',scroll,{passive:true});
    body.addEventListener('touchstart',begin,{passive:true});
    body.addEventListener('touchend',end,{passive:true});
    body.addEventListener('wheel',wheel,{passive:true});
    return ()=>{
      target.removeEventListener('scroll',scroll);
      body.removeEventListener('touchstart',begin);
      body.removeEventListener('touchend',end);
      body.removeEventListener('wheel',wheel);
    };
  },[enabled]);
}
