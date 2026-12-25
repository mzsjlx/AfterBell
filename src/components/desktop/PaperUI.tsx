import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Maximize2, Minus, Plus, RotateCw, X } from 'lucide-react';
import type { TaskPackage, TaskQuestion, TaskClassSubmission } from '../../types';
import { WindowPane } from './CourseUI';
import { QuestionDiagram } from '../mobile/QuestionDiagram';
import { checkObjectiveCorrect } from '../mobile/StudentHomeFlow';

export const types = { choice: '选择题', blank: '填空题', short: '简答题' };
export const numberOf = (i: number) => String(i + 1).padStart(2, '0');
export const origin = (p: TaskPackage) => (p.taskOrigin === 'lesson_post' ? '课后巩固' : '资料练习');
export const scoreOf = (s: TaskClassSubmission) => s.teacherScore ?? s.aiScore;
export const statusLabels = {
  ai_passed: 'AI 初审',
  teacher_confirmed: '已复核',
  needs_teacher: '待过目',
  needs_revision: '已退回',
};
export const failure = '未能保存，请检查本机存储或最新答卷状态。';
export function Tabs({
  items,
  value,
  change,
}: {
  items: [string, string, number?][];
  value: string;
  change: (k: string) => void;
}) {
  return (
    <div className="cu-tabs">
      {items.map(([key, label, n]) => (
        <button key={key} aria-pressed={value === key} onClick={() => change(key)}>
          {label}
          {n !== undefined && <span>　{n}</span>}
        </button>
      ))}
    </div>
  );
}
export function KindFilter({ value, change }: { value: string; change: (k: string) => void }) {
  return (
    <select aria-label="任务类型" value={value} onChange={(e) => change(e.target.value)}>
      <option value="">全部类型</option>
      {['作业', '测试', '考试'].map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
  );
}
export function Picker({
  pkg,
  index,
  change,
  done,
}: {
  pkg: TaskPackage;
  index: number;
  change: (i: number) => void;
  done?: (i: number) => boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);
  return (
    <div className="hw-picker" ref={ref} aria-label="题号">
      {pkg.questions.map((q, i) => (
        <button
          aria-label={'第 ' + (i + 1) + ' 题'}
          aria-current={i === index ? 'step' : undefined}
          data-done={done?.(i)}
          key={q.id}
          onClick={() => change(i)}
        >
          {numberOf(i)}
        </button>
      ))}
    </div>
  );
}

function PhotoStage({ src, zoom, angle }: { src: string; zoom: number; angle: number }) {
  const frame = useRef<HTMLDivElement>(null);
  const [ratio, aspect] = useState(1);
  const [size, resize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const view = frame.current!;
    const observer = new ResizeObserver(() => resize({ w: view.clientWidth, h: view.clientHeight }));
    observer.observe(view);
    return () => observer.disconnect();
  }, []);
  const turned = angle % 180 !== 0;
  const w = Math.min(turned ? size.h : size.w, (turned ? size.w : size.h) * ratio) * zoom,
    h = w / ratio;
  return (
    <div className="hw-photo-view" ref={frame}>
      <div style={{ width: turned ? h : w, height: turned ? w : h }}>
        <img
          src={src}
          alt="原图"
          onLoad={(e) => aspect(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)}
          style={{ width: w, height: h, transform: 'translate(-50%, -50%) rotate(' + angle + 'deg)' }}
        />
      </div>
    </div>
  );
}
export function Photos({
  images,
  remove,
  label = '答题图片',
}: {
  images: string[];
  remove?: (i: number) => void;
  label?: string;
}) {
  const [current, set] = useState<number | null>(null);
  const [zoom, scale] = useState(1);
  const [angle, rotate] = useState(0);
  const show = (i: number | null) => {
    scale(1);
    rotate(0);
    set(i);
  };
  if (!images.length) return null;
  return (
    <div className="hw-photos">
      {images.map((src, i) => (
        <div key={i}>
          <button type="button" aria-label={'放大' + label + (i + 1)} onClick={() => show(i)}>
            <img alt={label + (i + 1)} src={src} />
            <Maximize2 />
          </button>
          {remove && (
            <button
              className="hw-remove"
              type="button"
              aria-label={'移除图片' + (i + 1)}
              onClick={() => remove(i)}
            >
              <X />
            </button>
          )}
        </div>
      ))}
      {current !== null && images[current] && (
        <WindowPane title={label + '　' + (current + 1) + ' / ' + images.length} close={() => show(null)}>
          <PhotoStage key={current} src={images[current]} zoom={zoom} angle={angle} />
          <footer>
            <button
              className="cu-icon"
              aria-label="上一张"
              disabled={!current}
              onClick={() => show(current - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="cu-icon"
              aria-label="缩小"
              disabled={zoom <= 0.5}
              onClick={() => scale(zoom - 0.25)}
            >
              <Minus />
            </button>
            <button onClick={() => show(current)}>{zoom * 100}%</button>
            <button
              className="cu-icon"
              aria-label="放大"
              disabled={zoom >= 3}
              onClick={() => scale(zoom + 0.25)}
            >
              <Plus />
            </button>
            <button className="cu-icon" aria-label="旋转" onClick={() => rotate(angle + 90)}>
              <RotateCw />
            </button>
            <button
              className="cu-icon"
              aria-label="下一张"
              disabled={current === images.length - 1}
              onClick={() => show(current + 1)}
            >
              <ChevronRight />
            </button>
          </footer>
        </WindowPane>
      )}
    </div>
  );
}
export function Prompt({ q, index }: { q: TaskQuestion; index: number }) {
  return (
    <>
      <div className="cu-section hw-kind">
        <h2>
          {numberOf(index)}　{types[q.kind]}
        </h2>
      </div>
      <p className="hw-question">{q.prompt}</p>
      <QuestionDiagram prompt={q.prompt} />
    </>
  );
}
export function Options({
  q,
  value,
  change,
  correct = false,
}: {
  q: TaskQuestion;
  value?: number | string;
  change?: (n: number) => void;
  correct?: boolean;
}) {
  const right = correct ? q.correctIndex : undefined;
  return (
    <div className="hw-options">
      {q.options?.map((option, i) => {
        const picked = i === value;
        return (
          <button
            key={i}
            aria-pressed={picked}
            aria-disabled={!change}
            data-mark={i === right ? 'yes' : picked && right !== undefined ? 'no' : undefined}
            onClick={() => change?.(i)}
          >
            <b>{String.fromCharCode(i + 65)}</b>
            <span>{option}</span>
            {i === right ? (
              <small>{picked ? '作答正确' : '正确答案'}</small>
            ) : picked ? (
              change ? (
                <Check />
              ) : (
                <small>所选答案</small>
              )
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
export function Reference({ q }: { q: TaskQuestion }) {
  const key =
    q.kind === 'choice' && q.correctIndex !== undefined
      ? String.fromCharCode(65 + q.correctIndex) + '　' + (q.options?.[q.correctIndex] || '')
      : q.referenceAnswer;
  return (
    <div className="hw-ref">
      <small>{q.kind === 'short' ? '参考要点' : '参考答案'}</small>
      <p>{key || '暂无参考答案'}</p>
      {q.explanation && (
        <>
          <small>解析</small>
          <p>{q.explanation}</p>
        </>
      )}
    </div>
  );
}
export function ReadAnswer({
  q,
  sub,
  correct = true,
}: {
  q: TaskQuestion;
  sub: TaskClassSubmission;
  correct?: boolean;
}) {
  const raw = sub.answers?.[q.id];
  const right = correct ? checkObjectiveCorrect(q, raw) : null;
  const photos = sub.questionImages?.[q.id] || [];
  return (
    <div className="hw-read">
      <div className="cu-section">
        <strong>学生作答</strong>
        {right !== null && <em>{right ? '正确' : '错误'}</em>}
      </div>
      {q.kind === 'choice' ? (
        <Options q={q} value={raw} correct={correct} />
      ) : (
        <>
          <p>{String(raw ?? '').trim() ? raw : photos.length ? '见答题图片' : '未填写文字'}</p>
          <Photos images={photos} />
        </>
      )}
      {!sub.questionImages && !!sub.attachmentImages?.length && (
        <>
          <small>整卷附件</small>
          <Photos label="整卷附件" images={sub.attachmentImages} />
        </>
      )}
    </div>
  );
}
