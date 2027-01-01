import { useEffect, useMemo } from 'react';
import { ArrowUpRight, CalendarDays, ChevronRight } from 'lucide-react';
import type { Controls } from './auth';
import type { StudentTask, StudentTasks } from './paper-api';
import { actionable, localStamp, taskLabel } from './MobileFeed';
import { paperTypes } from './teacher-paper';
import { useAcademic, type Navigate } from './study';
import './desktop-student-feed.css';

const activityDate = (task: StudentTask) => task.status === 'open' ? task.deadline : task.submittedAt;

// The unfiltered endpoint returns all of this student's active enrollments.
// Two assignments with identical names can still have different recipients.
function summarize(data: StudentTasks) {
  const all = Array.from(new Map(data.items.map(task => [task.recipientId, task])).values());
  const pending = all.filter(actionable).sort((a,b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  const history = all.filter(task => !actionable(task)).sort((a,b) =>
    Date.parse(activityDate(b) || b.deadline) - Date.parse(activityDate(a) || a.deadline));
  // H-01 and H-02 reserve a row each for work to do, work awaiting review
  // and released results. Fill unused rows with the nearest remaining tasks.
  const items = new Set<StudentTask>();
  if (pending.length) items.add(pending[0]);
  for (const stage of ['submitted','graded']) {
    const latest = history.find(task => task.status === stage);
    if (latest) items.add(latest);
  }
  for (const task of [...pending,...history]) {
    if (items.size === 3) break;
    items.add(task);
  }
  return {
    items: Array.from(items), pending: pending.length, first: pending[0]?.title,
    nextDeadline: pending[0]?.deadline, today: localStamp(data.serverTime).slice(0,10),
  };
}

export function useStudentFeed(auth: Controls) {
  const { data, error, reload } = useAcademic<StudentTasks>(auth, '/papers/tasks', {});
  const summary = useMemo(() => data && summarize(data), [data]);
  useEffect(() => {
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [reload]);
  useEffect(() => {
    if (!data || !summary?.nextDeadline) return;
    // Re-read at the deadline. Only the server can confirm an extension or expiry.
    const remaining = Date.parse(summary.nextDeadline) - Date.parse(data.serverTime);
    const timer = window.setTimeout(reload, Math.min(Math.max(1000,remaining + 100), 2147483647));
    return () => window.clearTimeout(timer);
  }, [data,summary,reload]);
  return { ...summary, error, reload };
}

type Props = { feed: ReturnType<typeof useStudentFeed>; go: Navigate; studio: boolean };

export function StudentFeed({feed,go,studio}: Props) {
  const {items,today,error,reload} = feed;
  const Action = studio ? ArrowUpRight : ChevronRight;
  return <section className="pc-activity" aria-label="学习动态">
    <div className="pc-heading">
      <h2>学习动态</h2>
      <button type="button" onClick={() => go({page:'papers'})}>全部作业<ChevronRight size={16}/></button>
    </div>
    {error ? <div className="pc-feed-status" role="alert">学习动态加载失败
      <button type="button" onClick={reload}>重新加载</button>
    </div> : !items?.length ? <div className="pc-feed-status" role="status">
      {items ? '暂无作业' : '正在读取学习动态…'}
    </div> : items.map(task => {
      const value = activityDate(task);
      const stamp = value && localStamp(value);
      const day = stamp && stamp.slice(5,10).replace('-','.');
      const date = stamp && (today === stamp.slice(0,10) ? '今天' : Number(stamp.slice(5,7))+'月'+Number(stamp.slice(8,10))+'日');
      const time = stamp ? stamp.slice(-5) + (task.status==='open' ? ' 截止' : ' 提交') : '';
      const category = task.source === 'lesson' ? '练习' : paperTypes[task.paperType ?? 'homework'];
      const duplicate = items.some(item => item !== task && item.title === task.title);
      const due = actionable(task);
      const label = taskLabel(task);
      const hint = [task.title,task.course,task.name,stamp && stamp.slice(0,10),time,label].filter(Boolean).join(' · ');
      return <button type="button" key={task.recipientId} data-recipient={task.recipientId}
        className={due ? 'pc-task due' : 'pc-task'} title={hint} aria-label={hint}
        onClick={() => go({page:'answer',recipientId:task.recipientId})}>
        {studio && day ? <time dateTime={value!}>{day}</time> : <CalendarDays aria-hidden strokeWidth={1.7}/>}
        <span>
          <strong>{task.title}</strong>
          <small>{duplicate && task.name+' · '}{studio ? category : date}{time && (studio ? ' · ' : ' ')}{time}</small>
        </span>
        <b>{label}{due && <Action aria-hidden/>}</b>
      </button>;
    })}
  </section>;
}
