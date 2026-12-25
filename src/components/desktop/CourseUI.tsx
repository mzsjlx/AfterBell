import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react';
import type { ResourceFile } from '../../types';
import { downloadMaterial, teachingSample } from '../../services/materialLibrary';
import type { StudentHomeView } from '../mobile/StudentHomeFlow';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';

export function progressSection(v: TeacherHomeView) {
  return v.level === 'class_recaps' || v.level === 'class_recap_detail'
    ? '课堂复盘'
    : v.level === 'class_performance'
      ? '平时分台账'
      : undefined;
}

export const studentWork = (v: StudentHomeView) =>
  ['homework', 'course_tasks', 'task_detail', 'task_solving', 'task_submitted', 'task_extensions'].includes(
    v.level
  );
export const teacherWork = (v: TeacherHomeView) =>
  ['global_review_list', 'class_review_list', 'class_review_detail'].includes(v.level);
export const studentProgress = (v: StudentHomeView) =>
  v.level === 'course_analytics' || v.level === 'lesson_summaries' || v.level === 'lesson_summary_detail';
export const teacherProgress = (v: TeacherHomeView) =>
  v.level === 'class_analytics' || v.level === 'class_performance' || v.level === 'class_recaps' || v.level === 'class_recap_detail';
export const studentPage = (v: StudentHomeView) =>
  studentProgress(v) ||
  v.level === 'live_class' ||
  studentWork(v) ||
  ['courses', 'course_detail', 'course_materials'].includes(v.level);
export const teacherPage = (v: TeacherHomeView) =>
  teacherProgress(v) ||
  v.level === 'class_live' ||
  teacherWork(v) ||
  ['courses', 'class_hub', 'class_members', 'class_materials', 'materials'].includes(v.level);

// Mount each native page once. Covering it with details or a legacy flow preserves the
// underlying page's search, selection and scroll offsets until it is popped.
export function lastPage<T>(stack: T[], native: (v: T) => boolean) {
  for (let i = stack.length - 1; i > 0; i--) if (native(stack[i])) return i;
  return 0;
}

export function Trail({
  back,
  items,
  children,
}: {
  back: () => void;
  items: [string, (() => void)?][];
  children?: ReactNode;
}) {
  return (
    <div className="cu-trail">
      <button aria-label="返回" className="cu-icon" onClick={back}>
        <ArrowLeft />
      </button>
      <nav aria-label="页面路径">
        {items.map(([name, go], i) =>
          go ? (
            <button key={i} onClick={go} title={name}>
              {name}
            </button>
          ) : (
            <strong key={i} title={name}>
              {name}
            </strong>
          )
        )}
      </nav>
      {children}
    </div>
  );
}
export function Find({
  value,
  change,
  label,
}: {
  value: string;
  change: (q: string) => void;
  label: string;
}) {
  return (
    <label className="cu-find">
      <Search size={19} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function matches(q: string, ...fields: (string | undefined)[]) {
  return fields.join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
export function usePager<T>(rows: T[], size: number, initialRow = -1) {
  const [index, go] = useState(() => Math.max(0, Math.floor(initialRow / size)));
  const count = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(Math.max(index, 0), count - 1);
  const start = page * size;
  const pages = Array.from(new Set([0, page - 1, page, page + 1, count - 1]))
    .filter((i) => i >= 0 && i < count)
    .sort((a, b) => a - b);
  const controls = rows.length > 0 && (
    <nav className="cu-pager" aria-label="分页">
      <small>
        第 {start + 1}–{Math.min(rows.length, start + size)} 项，共 {rows.length} 项
      </small>
      {count > 1 && (
        <>
          <button aria-label="上一页" disabled={!page} onClick={() => go(page - 1)}>
            <ChevronLeft size={17} />
          </button>
          {pages.map((i, k) => (
            <span key={i}>
              {k > 0 && i - pages[k - 1] > 1 && '…'}
              <button aria-current={i === page ? 'page' : undefined} onClick={() => go(i)}>
                {i + 1}
              </button>
            </span>
          ))}
          <button aria-label="下一页" disabled={page === count - 1} onClick={() => go(page + 1)}>
            <ChevronRight size={17} />
          </button>
        </>
      )}
    </nav>
  );
  return { go, page, items: rows.slice(start, start + size), controls };
}

export function Empty({
  text, reset, children,
}: { text: string; reset?: () => void; children?: ReactNode }) {
  return (
    <div className="cu-empty">
      <div className="cu-bun" />
      <strong>{text}</strong>
      {children}
      {reset && (
        <button className="cu-btn" onClick={reset}>
          重置筛选
        </button>
      )}
    </div>
  );
}

export function Cover({ name, index = 0, sub }: { name: string; index?: number; sub?: string }) {
  return (
    <div className={'pc-cover cu-cover pc-cover-' + (index % 4)} aria-hidden="true">
      <strong>{name}</strong>
      {sub && <small>{sub}</small>}
      <svg viewBox="0 0 200 100" preserveAspectRatio="none">
        <path d="M0 16 C80 10 105 110 200 24 V100 H0Z" fill="currentColor" opacity=".21" />
        <path d="M0 80 C68 88 150 0 200 14 V100 H0Z" fill="currentColor" opacity=".32" />
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d={
              [
                'M0 75 Q50 ' + i + ' 110 ' + (60 + i * 2) + ' T210 20',
                'M0 40 Q64 ' + (100 - i * 4) + ' 96 45 T210 ' + i * 4,
                'M0 84 L68 ' + (46 - i * 2) + ' L100 56 L160 ' + i * 2 + ' L200 35',
                'M0 99 Q105 ' + (14 + i * 6) + ' 210 12',
              ][index % 4]
            }
            fill="none"
            stroke="white"
            strokeWidth=".85"
            opacity=".85"
          />
        ))}
      </svg>
    </div>
  );
}

export function WindowPane({
  title,
  close,
  children,
  busy = false,
  side = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className={'cu-window' + (side ? ' side' : '')}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="关闭" disabled={busy} className="cu-icon" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function DownloadButton({ file }: { file: ResourceFile }) {
  const [error, setError] = useState('');
  return (
    <>
      <button
        className="cu-btn"
        onClick={async () => {
          setError('');
          try {
            await downloadMaterial(file);
          } catch {
            setError(file.id);
          }
        }}
      >
        <Download />
        {file.attachmentName || file.id === teachingSample
          ? '下载原件'
          : file.textContent
            ? '下载正文'
            : '下载摘要'}
      </button>
      {error === file.id && <span role="alert">未找到原件</span>}
    </>
  );
}
