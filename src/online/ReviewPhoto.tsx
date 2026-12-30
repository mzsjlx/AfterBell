import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Controls } from './auth';
import type { ReviewAttempt, ReviewQuestion, ReviewRecord, ReviewRow } from './grade-api';
import { stamp } from './MaterialTools';
import { Preview } from './StudentPaperEditor';
import { useAcademic } from './study';
import { Pending } from './StudyTools';
import { useMobileViewport } from './mobile-navigation';
import './review-photo.css';

export const reviewLabel: Record<ReviewRow['state'], string> = {
  none: '待过目', ai: 'AI 初审', objective: '客观题初核', draft: '批阅草稿', returned: '已退回',
  confirmed: '已确认', published: '已发布', corrected: '已更正',
};

function PhotoDetail({ url, number, dismiss }: { url:string; number:number; dismiss:()=>void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="rv-photo-view" aria-label={'答题图片 ' + number}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <img src={url} alt={'答题图片 ' + number} draggable={false}
      onPointerDown={event => {
        start.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={event => {
        if (start.current != null && event.clientY - start.current > 55) dismiss();
        start.current = undefined;
      }} onPointerCancel={() => { start.current = undefined; }} />
    <footer>下拉或轻点背景折回原位<button type="button" onClick={dismiss}>收起</button></footer>
  </dialog>;
}

function Thumbnail({ blob, number }: { blob:Blob; number:number }) {
  const [url, setURL] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setURL(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  if (!url) return null;
  return <>
    <button type="button" className="rv-thumbnail" aria-label={'查看答题图片 ' + number}
      onClick={event => { event.stopPropagation(); setOpen(true); }}>
      <img src={url} alt={'答题图片 ' + number}/>
    </button>
    {open && <PhotoDetail {...{ url, number }} dismiss={() => setOpen(false)}/>}
  </>;
}

export function ReviewPhoto({ auth, recipientId, submissionId, fileId, number }: {
  auth: Controls; recipientId: string; submissionId: string; fileId: string; number: number;
}) {
  const result = useAcademic<Blob>(auth, '/grades/photo', { recipientId, submissionId, fileId });
  const mobile = useMobileViewport();
  if (mobile && result.data) return <Thumbnail blob={result.data} number={number}/>;
  return result.data ? <Preview number={number} file={result.data} /> : <Pending {...result} />;
}

export function ReviewAnswer({ question, attempt, auth, recipientId }: {
  question: ReviewQuestion; attempt: ReviewAttempt; auth: Controls; recipientId: string;
}) {
  const parts = question.parts.length ? question.parts.map((_, i) => i + 1) : [0];
  return <div className="rv-answers">
    {parts.map(part => {
      const answer = attempt.answers.find(a => a.questionId === question.id && a.part === part && !a.extension);
      return <div key={part}>
        {part > 0 && <strong className="sp-text">（{part}）{question.parts[part - 1]}</strong>}
        {answer?.body ? <p className="mat-text">{answer.body}</p> : !answer?.fileIds.length && <small>未作答</small>}
        {!!answer?.fileIds.length && <div className="sp-photos">{answer.fileIds.map((id, index) =>
          <div key={id}>
            <ReviewPhoto auth={auth} recipientId={recipientId} submissionId={attempt.submissionId} fileId={id} number={index + 1} />
          </div>)}</div>}
      </div>;
    })}
  </div>;
}

export function ReviewRecordView({ value, questionId, returnLabel }: { value: ReviewRecord; questionId: string; returnLabel?: string }) {
  const mark = value.marks.find(m => m.questionId === questionId);
  return <section className="rv-history">
    <div className="sp-row">
      <b>{reviewLabel[value.state]}{value.score !== null && ' · ' + value.score + ' 分'}</b>
      <small>{value.reviewer} · {stamp(value.createdAt)}</small>
    </div>
    {mark?.points != null && <p>本题得分　{mark.points}</p>}
    {mark?.comment && <p className="sp-text">本题评语　{mark.comment}</p>}
    {value.feedback && <p className="sp-text">总评　{value.feedback}</p>}
    {returnLabel && value.returnUntil && <>
      <p className="sp-text">{returnLabel}　{value.reason}</p>
      <small>订正截止　{stamp(value.returnUntil)}（北京时间）</small>
    </>}
    {value.reason && value.state !== 'returned' && <p className="sp-text">更正原因　{value.reason}</p>}
  </section>;
}
