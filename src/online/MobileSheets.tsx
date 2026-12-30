import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  BookOpen, BookOpenText, ChartNoAxesCombined, Check, ChevronRight, CircuitBoard, LibraryBig,
  SlidersHorizontal, SquarePen, X,
} from 'lucide-react';
import type { Appearance } from './Appearance';
import type { Group } from './study';
import './mobile-sheets.css';

type Props = {
  tools?: ReactNode;
  sheet: 'courses' | 'appearance';
  appearance: Appearance;
  selected?: Group;
  groups?: Group[];
  error?: string;
  offset: number;
  limit: number;
  total: number;
  onOffset: (offset: number) => void;
  onRetry: () => void;
  onSelect: (group: Group) => void;
  onAll: () => void;
  onAppearance: () => void;
  onClose: () => void;
};

function ThemePreviews({ appearance, selected }: Pick<Props, 'appearance' | 'selected'>) {
  return <>
    <h3>外观</h3>
    <div className="ms-choices">
      {(['sunny', 'studio'] as const).map(theme => {
        const active = appearance.theme === theme;
        return <button key={theme} type="button" className={'ms-' + theme}
          aria-pressed={active} onClick={() => appearance.choose(theme)}>
          <span className="ms-scene" aria-hidden="true">
            <span className="ms-cover">
              <b>铃后</b>
              <strong>{selected?.name || '我的课程'}</strong>
              <i />
            </span>
            <span className="ms-icons">
              {theme === 'sunny' ? <><i /><i /><i /><i /></> : <>
                <LibraryBig size={13} /><SquarePen size={13} />
                <BookOpenText size={13} /><ChartNoAxesCombined size={13} />
              </>}
            </span>
          </span>
          <span className="ms-label">{theme === 'sunny' ? '晴日' : '光序'}
            {active && <Check size={17} aria-hidden="true" />}
          </span>
        </button>;
      })}
    </div>
    <h3>当前课程</h3>
  </>;
}

function CourseList({ groups, selected, error, offset, limit, total, onSelect, onOffset, onRetry }: Props) {
  if (error) return <div className="ms-state" role="alert">
    {error}<button type="button" onClick={onRetry}>重试</button>
  </div>;
  if (!groups) return <div className="ms-state" role="status">正在读取课程…</div>;
  return <>
    {groups.length === 0 && <div className="ms-state" role="status">暂无课程</div>}
    {groups.map(group => {
      const active = group.id === selected?.id;
      const Icon = group.name.includes('电路') ? CircuitBoard : BookOpen;
      const subtitle = group.groupName + (group.status === 'pending' ? ' · 待审核' : '');
      return <button key={group.id} type="button" className="ms-course" aria-pressed={active}
        aria-label={group.name + ' ' + subtitle}
        onClick={() => onSelect(group)}>
        <Icon size={23} aria-hidden="true" />
        <span>{group.name}<small>{subtitle}</small></span>
        {active && <Check size={18} aria-hidden="true" />}
      </button>;
    })}
    {(offset > 0 || total > limit) && <div className="ms-pages">
      <button type="button" disabled={!offset} onClick={() => onOffset(Math.max(0, offset - limit))}>上一页</button>
      <span>{Math.floor(offset / limit) + 1} / {Math.max(1, Math.ceil(total / limit))}</span>
      <button type="button" disabled={offset + limit >= total} onClick={() => onOffset(offset + limit)}>下一页</button>
    </div>}
  </>;
}

// One native modal for both steps. The Android host dispatches a cancel event to the
// open dialog first. Theme changes and course paging must never remount its opener.
export function MobileSheets(props: Props) {
  const { sheet, appearance, selected, onClose, onAll, onAppearance } = props;
  const personalizing = sheet === 'appearance';
  const title = personalizing ? '个性化' : '切换课程';
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const el = dialog.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [sheet, props.offset]);
  useLayoutEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, [sheet]);

  return <dialog ref={dialog} className="ms-sheet" aria-label={title} aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="ms-panel">
      <div className="ms-head">
        <h2>{title}</h2>
        {!personalizing && !props.tools && <button className="ms-all" type="button" onClick={onAll}>全部课程</button>}
        <button type="button" ref={close} aria-label="关闭" onClick={onClose}><X size={21} /></button>
      </div>
      <div className="ms-body" ref={body}>
        {!personalizing && props.tools}
        {personalizing && <ThemePreviews appearance={appearance} selected={selected} />}
        <CourseList {...props} />
      </div>
      {personalizing
        ? <button className="ms-done" type="button" onClick={onClose}>完成</button>
        : <button className="ms-open" type="button" aria-label="个性化" onClick={onAppearance}>
          <SlidersHorizontal size={19} />个性化<span>{appearance.label}</span><ChevronRight size={15} />
        </button>}
    </div>
  </dialog>;
}
