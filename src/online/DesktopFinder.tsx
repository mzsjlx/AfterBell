import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Rabbit, Search } from 'lucide-react';
import type { Controls, User } from './auth';
import type { Navigate, Route } from './study';
import { desktopSearch, type SearchHit } from './desktop-search';
import './desktop-finder.css';

type Props = { auth: Controls; user: User; go: Navigate; query: string; onQuery: (value: string) => void };

function Results({ auth, teacher, q, pick }: {
  auth: Controls; teacher: boolean; q: string; pick: (route: Route) => void;
}) {
  const [items, setItems] = useState<SearchHit[]>([]);
  const [limit, setLimit] = useState(12);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [attempt, retry] = useState(0);
  const read = useRef(auth.academic);
  read.current = auth.academic;
  const next = useRef<() => void>(() => {});
  useEffect(() => {
    const ctrl = new AbortController();
    const pages = desktopSearch(read.current, teacher, q, ctrl.signal);
    const hits = new Map<string, SearchHit>();
    setItems([]); setLoading(true); setFailed(false); setMore(false); setLimit(12);
    async function load() {
      setLoading(true);
      try {
        for (let i = 0; i < 3; i++) {
          const page = await pages.next();
          if (ctrl.signal.aborted || page.done) return;
          for (const item of page.value.hits) hits.set(JSON.stringify(item.route), item);
          setItems([...hits.values()]);
          setMore(page.value.more);
          if (!page.value.more || hits.size >= 12) break;
        }
      } catch {
        if (!ctrl.signal.aborted) {
          setItems([]);
          setFailed(true);
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }
    next.current = load;
    const timer = window.setTimeout(load, 280);
    return () => { window.clearTimeout(timer); ctrl.abort(); };
  }, [q, teacher, attempt]);
  return <div className="pc-pop pc-results" role="group" aria-label="搜索结果"
    onMouseDown={e => e.preventDefault()}>
    {items.slice(0, limit).map(hit =>
      <button type="button" key={JSON.stringify(hit.route)} title={hit.label} onClick={() => pick(hit.route)}>
        <small>{hit.kind}</small><span>{hit.label}</span><ChevronRight size={16}/>
      </button>)}
    {loading ? <p role="status">正在查找…</p> :
      failed ? <button type="button" className="pc-more" onClick={() => retry(n => n+1)}>搜索未完成，点击重试</button> :
      items.length > limit || more ? <button type="button" className="pc-more" onClick={() => {
        if (items.length <= limit) next.current();
        setLimit(n => n + 12);
      }}>{items.length > limit ? '查看更多' : '继续查找'}</button> :
      !items.length && <>
        <p role="status">没有找到相关内容</p>
        <button type="button" onClick={() => pick({page:'agent', q})}>
          <Rabbit size={18}/><span>带到小铃提问</span><ChevronRight size={16}/>
        </button>
      </>}
  </div>;
}

export function DesktopFinder({ auth, user, go, query, onQuery }: Props) {
  const [open, show] = useState(false);
  const [composing, compose] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  useEffect(() => {
    const hide = () => { if (document.hidden) show(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  return <div className="pc-find"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) show(false); }}
    onKeyDown={event => {
      if (composing || event.nativeEvent.isComposing || event.keyCode === 229) return;
      const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        input.current?.focus();
        show(false);
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        show(true);
        const i = buttons.findIndex(button => button === event.target);
        const target = event.key === 'ArrowDown' ? i+1 : i === -1 ? buttons.length-1 : i-1;
        (buttons[target] ?? input.current)?.focus();
      } else if (event.key === 'Enter' && event.target === input.current) {
        event.preventDefault();
        if (!open) show(true);
        else buttons[0]?.click();
      }
    }}>
    <Search size={21} aria-hidden="true"/>
    <input ref={input} type="search" aria-label="搜索课程、作业或资料" placeholder="搜索课程、作业或资料"
      maxLength={80} autoComplete="off" value={query}
      onFocus={() => show(true)} onClick={() => show(true)}
      onCompositionStart={() => compose(true)} onCompositionEnd={() => compose(false)}
      onChange={e => { onQuery(e.target.value); show(true); }}/>
    {open && q && !composing && <Results key={q} auth={auth} teacher={user.active?.role==='teacher'} q={q}
      pick={route => { if (!auth.busy) { show(false); go(route); } }}/>}
  </div>;
}
