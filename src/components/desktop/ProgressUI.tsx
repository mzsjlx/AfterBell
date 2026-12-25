import { useId, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ChevronDown, Bookmark } from 'lucide-react';
import type {
  AppState,
  LiveClassActions,
  StudentGradeBreakdown,
  LessonRecapRecord as Lesson,
} from '../../types';
import { weights, weighted, contribution, type Activity } from '../../services/progress';
import { WindowPane, Empty } from './CourseUI';

export type ProgressProps<V> = {
  nested?: boolean;
  state: AppState;
  view: V;
  open: (view: V) => void;
  replace: (view: V) => void;
  back: () => void;
  ask: (prompt: string) => void;
  actions?: LiveClassActions;
};
export function Select({
  label,
  value,
  change,
  options,
}: {
  label: string;
  value: string;
  change: (q: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="pg-select">
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
export function Tabs({
  labels,
  tab,
  choose,
  children,
}: {
  labels: string[];
  tab: number;
  choose: (n: number) => void;
  children?: ReactNode;
}) {
  return (
    <div className="pg-tabs">
      <div>
        {labels.map((t, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => choose(i)}>
            {t}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
export function Step({
  index,
  total,
  change,
  noun = '位',
}: {
  index: number;
  total: number;
  change: (i: number) => void;
  noun?: string;
}) {
  return total > 1 && index >= 0 ? (
    <div className="pg-step">
      <button
        className="cu-icon"
        aria-label={'上一' + noun}
        disabled={index === 0}
        onClick={() => change(index - 1)}
      >
        <ChevronLeft />
      </button>
      {index + 1} / {total}
      <button
        className="cu-icon"
        aria-label={'下一' + noun}
        disabled={index === total - 1}
        onClick={() => change(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null;
}
export function Save({
  lesson: l,
  actions,
  full,
}: {
  lesson: Lesson;
  actions?: LiveClassActions;
  full?: boolean;
}) {
  const saved = !!l.studentTakeawaySaved;
  return (
    <button
      disabled={!actions?.toggleRecapTakeawaySaved}
      aria-label={(saved ? '取消收藏' : '收藏') + l.lessonTitle}
      aria-pressed={saved}
      className="pg-save"
      onClick={() => actions?.toggleRecapTakeawaySaved?.(l.id)}
    >
      <Bookmark size={21} fill={saved ? 'currentColor' : 'none'} />
      {full && (saved ? '已收藏' : '收藏')}
    </button>
  );
}
export function Meter({ value, limit }: { value: number | undefined; limit?: number }) {
  return (
    <div className="pg-meter">
      <div>
        <i
          style={{ width: (value ?? 0) + '%' }}
          className={limit && value != null && value < limit ? 'low' : ''}
        />
        {limit && <b style={{ left: limit + '%' }} />}
      </div>
      {value == null ? '—' : value + '%'}
    </div>
  );
}
export function Trend({
  score,
  teacher,
  completion,
}: {
  score: number;
  teacher?: boolean;
  completion?: number;
}) {
  const id = useId(),
    [idx, choose] = useState(5),
    [rate, toggle] = useState(false);
  const vals = rate
    ? [80, 84, 85, 88, 90, completion!]
    : (teacher ? [-9, -6, -7, -3, -1, 0] : [-10, -7, -8, -4, -2, 0]).map((v, i) =>
        Math.max((teacher ? [66, 68, 70, 72, 74, 0] : [62, 65, 66, 70, 72, 0])[i], score + v)
      );
  const floor = Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10),
    ceil = Math.min(100, Math.ceil((Math.max(...vals) + 4) / 10) * 10);
  const coords = vals.map((v, i) => ({ x: i * 20, y: (100 * (ceil - v)) / (ceil - floor) }));
  const divisions = (ceil - floor) % 20 === 0 ? 4 : 3;
  const path = coords
    .map(({ x, y }, i) =>
      i ? 'C ' + (x - 10) + ' ' + coords[i - 1].y + ' ' + (x - 10) + ' ' + y + ' ' + x + ' ' + y : 'M 0 ' + y
    )
    .join(' ');
  const labels = vals.map((_, i) => (i === 5 ? '本讲' : '前' + (5 - i) + '讲'));
  return (
    <div className="pg-trend">
      <div className="pg-row">
        <h2>{rate ? '任务完成率' : '成绩趋势'}</h2>
        <small>
          估算 · {labels[idx]} {vals[idx]}
          {rate ? '%' : ' 分'}
        </small>
        {completion != null && (
          <button className="pg-link" onClick={() => toggle(!rate)}>
            {rate ? '看成绩' : '看完成率'} <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="pg-chart">
        {Array.from({ length: divisions + 1 }, (_, n) => (
          <div key={n} style={{ top: (n * 100) / divisions + '%' }}>
            <span>{Math.round(ceil - ((ceil - floor) * n) / divisions)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".28" />
              <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <path d={path + ' L100 100 L0 100 Z'} fill={'url(#' + id + ')'} />
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {coords.map(({ x, y }, i) => (
          <button
            key={i}
            aria-label={labels[i] + ' 估算 ' + vals[i]}
            aria-pressed={idx === i}
            style={{ left: x + '%' }}
            onClick={() => choose(i)}
          >
            <i style={{ top: y + '%' }}>
              <b>{vals[i]}</b>
            </i>
            <span>{labels[i]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
export function GradeTable({ g }: { g: StudentGradeBreakdown }) {
  return (
    <div className="pg-grade">
      <div className="pg-ribbon">
        {weights.map((w) => (
          <i key={w.key} style={{ width: w.weight + '%' }} />
        ))}
      </div>
      <table>
        <thead>
          <tr>
            <th>项目</th>
            <th>原始分</th>
            <th>权重</th>
            <th>折算分</th>
          </tr>
        </thead>
        <tbody>
          {weights.map((w) => (
            <tr key={w.key}>
              <td title={w.label}>
                <i />
                {w.short}
              </td>
              <td>{g[w.key]}</td>
              <td>{w.weight}%</td>
              <td>{((g[w.key] * w.weight) / 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>加权成绩</th>
            <td>{weighted(g).toFixed(2)}</td>
          </tr>
          <tr>
            <th colSpan={3}>
              互动加分　<em>+{g.classroomBonus}</em>
            </th>
            <td>+{contribution(g.classroomBonus)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
export function Rules() {
  const [show, set] = useState(false);
  return (
    <>
      <button className="pg-link" onClick={() => set(true)}>
        计分规则 <ChevronRight size={16} />
      </button>
      {show && (
        <WindowPane title="计分规则" close={() => set(false)}>
          <div className="pg-rules">
            {weights.map((w) => (
              <div className="pg-row" key={w.key}>
                {w.label}
                <b>{w.weight}%</b>
              </div>
            ))}
            <p>分项成绩取自课程档案。单次作业分数可在表现记录中查看，批阅后不会自动重算课程作业分。</p>
            <p>四项成绩加权后，每 1 分课堂互动加分再折算 0.8 分。总评四舍五入，范围为 50 至 100 分。</p>
          </div>
        </WindowPane>
      )}
    </>
  );
}
export function ActivityList({
  rows,
  current,
  click,
}: {
  rows: Activity[];
  current?: string;
  click?: (a: Activity) => void;
}) {
  return rows.length ? (
    <div className="pg-activities">
      {rows.map((r) => (
        <button key={r.id} aria-pressed={r.id === current} onClick={() => click?.(r)}>
          <small>{r.date || '时间未记录'}</small>
          <span>
            <b>{r.title}</b>
            {!!r.bonus && <em>+{r.bonus}</em>}
          </span>
          <small>{r.detail}</small>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  ) : (
    <Empty text="暂无表现记录" />
  );
}
