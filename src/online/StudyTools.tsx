import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { Navigate, Route } from './study';
import { read } from './Fields';

type PageProps = { route: Route; go: Navigate };
export const PAGE_SIZE = 12;

export function Pending({ error, reload }: { error?: string; reload: () => void }) {
  return <div className="edu-empty" role="status">
    {error || '加载中…'}
    {error && <button type="button" onClick={reload}><RefreshCw size={16} />重试</button>}
  </div>;
}

export function Pager({ route, go, total }: PageProps & { total: number }) {
  const offset = route.offset || 0;
  const limit = route.limit || PAGE_SIZE;
  if (total <= limit && offset === 0) return null;
  return <div className="edu-pages">
    <button type="button" aria-label="上一页" disabled={!offset}
      onClick={() => go({ ...route, offset: Math.max(0, offset - limit) }, true)}><ChevronLeft size={17} /></button>
    <span>{Math.min(total, offset + 1)}–{Math.min(offset + limit, total)} / {total}</span>
    <button type="button" aria-label="下一页" disabled={offset + limit >= total}
      onClick={() => go({ ...route, offset: offset + limit }, true)}><ChevronRight size={17} /></button>
  </div>;
}

export function SearchField({ route, go, label, placeholder, submit = '搜索' }: PageProps & {
  label: string; placeholder?: string; submit?: string;
}) {
  return <form className="edu-search" role="search" onSubmit={e => {
    e.preventDefault();
    go({ ...route, q: read(e.currentTarget)('q').trim() || undefined, offset: 0 }, true);
  }}>
      <input type="search" name="q" aria-label={label} placeholder={placeholder || label} key={route.q || ''}
      defaultValue={route.q} maxLength={60} onChange={e => {
        if (!e.target.value && route.q) go({ ...route, q: undefined, offset: 0 }, true);
      }} />
    <button aria-label={submit} type="submit"><Search size={17} /></button>
  </form>;
}
