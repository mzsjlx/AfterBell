import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight, CircleCheck, Clock3, CornerDownLeft, RotateCw, Search } from 'lucide-react';
import type { User } from './auth';
import type { Attendance, Lesson } from './lesson';
import type { Panel } from './Lessons';
import { DesktopRibbon } from './DesktopRibbon';
import './desktop-attendance.css';

type Props = Panel & {
  teacher: boolean;
  offline: boolean;
  checkIn: (code: string) => void;
  notice: string;
  clearNotice: () => void;
  user: User;
  lessonTitle?: string;
  preview?: ReactNode;
  pause?: ReactNode;
  onReturn?: () => void;
};

const labels: Record<Attendance, string> = {
  absent: '未到', present: '已到', pending: '待审批', rejected: '补签未通过',
};
const date = new Intl.DateTimeFormat('zh-CN', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Shanghai',
});

function Count({ lesson }: { lesson: Lesson }) {
  return <span aria-live="polite"><strong data-present={lesson.present}>{lesson.present}</strong> / {lesson.total} 人</span>;
}

function Warning({ notice }: { notice: string }) {
  return notice ? <div id="pca-alert" role="alert" className="ls-warning">{notice}</div> : null;
}

function Roll({ lesson, saving, command }: Panel) {
  const [query, setQuery] = useState('');
  const [selection, select] = useState<string>();
  const [limit, setLimit] = useState(20);
  const list = useRef<HTMLDivElement>(null);
  const people = lesson.roster || [];
  const pending = people.filter(row => row.status === 'pending').length;
  const missing = lesson.total - lesson.present;
  // Start on the active queue. An explicit choice always survives a live update.
  const filter = selection ?? (missing ? 'missing' : 'present');
  const search = query.trim().toLocaleLowerCase();
  const found = people.filter(row =>
    (filter === 'missing' ? row.status !== 'present' : !filter || row.status === filter) &&
    (row.name + ' ' + row.number).toLocaleLowerCase().includes(search));
  const items = [...found.filter(row => row.status === 'pending'), ...found.filter(row => row.status !== 'pending')];
  function change(next: string, text = query) {
    select(next);
    setQuery(text);
    setLimit(20);
    if (list.current) list.current.scrollTop = 0;
  }
  return <section className="pca-roll" aria-label="出勤名单">
    <div className="pca-heading">
      <h2>签到名单</h2>
      <select aria-label="筛选出勤状态" value={filter} onChange={e => change(e.target.value)}>
        <option value="">全部状态</option>
        <option value="missing">未签</option>
        {Object.entries(labels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
    <div className="pca-tabs">
      <button type="button" aria-label="未签" aria-pressed={filter === 'missing'} onClick={() => change('missing')}>未签 {missing}</button>
      <button type="button" aria-label="已签" aria-pressed={filter === 'present'} onClick={() => change('present')}>已签 {lesson.present}</button>
    </div>
    <label className="pca-search">
      <Search size="1.2em" />
      <input type="search" aria-label="查找出勤成员" placeholder="搜索姓名或学号" value={query}
        onChange={e => change(filter, e.target.value)} />
    </label>
    <div className="pca-list" ref={list}>
      {!items.length && <p className="ls-empty">{!people.length ? '暂无成员' :
        !query && filter === 'missing' ? '全员已签到' : '没有匹配的成员'}</p>}
      {items.slice(0, limit).map(row => {
        const here = row.status === 'present';
        const id = 'roll-' + row.memberId;
        const showStatus = !filter || lesson.endedAt || row.status === 'pending' || row.status === 'rejected';
        return <div key={row.memberId} className="ls-person">
          <div>
            <strong>{row.name}</strong>
            <small id={id}>{row.number}{showStatus && <span data-status={row.status}> · {labels[row.status]}</span>}</small>
          </div>
          {!lesson.endedAt && (row.status === 'pending' ? <div className="pca-review">
            <button type="button" disabled={saving} aria-label={'拒绝补签 ' + row.name} aria-describedby={id}
              onClick={() => command('reject', row)}>拒绝</button>
            <button type="button" disabled={saving} aria-label={'批准补签 ' + row.name} aria-describedby={id}
              className="pca-primary" onClick={() => command('approve', row)}>批准</button>
          </div> : <button type="button" disabled={saving} aria-describedby={id}
            aria-label={(here ? '设为未到 ' : '设为已到 ') + row.name}
            onClick={() => command('mark', row)}>{here ? '设为未到' : '补签'}</button>)}
        </div>;
      })}
      {items.length > limit && <button type="button" className="ls-more" onClick={() => setLimit(limit + 20)}>
        显示更多 · {items.length - limit} 人
      </button>}
    </div>
    <button type="button" className="pca-requests" aria-label="补签申请" aria-pressed={filter === 'pending'}
      onClick={() => change(filter === 'pending' ? 'missing' : 'pending', '')}>补签申请 <b>{pending}</b></button>
  </section>;
}

function Teacher({ preview, pause, offline, notice, ...panel }: Props) {
  const { lesson, open, command, saving, remaining } = panel;
  const code = open && !offline && !lesson.endedAt && lesson.code;
  const groups = lesson.groups.map(g => g.groupName).join('、');
  const percent = lesson.total ? Math.round(100 * lesson.present / lesson.total) : 0;
  return <div className="pca pca-teacher">
    <section className="pca-main">
      <div className="pca-heading"><h1>课堂签到</h1>{preview}</div>
      <div className="pca-ticket">
        <div className="pca-caption">签到口令
          {code && <span aria-label="口令剩余时间"><Clock3 size="1em" />{remaining}</span>}
        </div>
        {code ? <div className="ls-digits" aria-label="当前签到口令" data-lesson-code>
          {code.split('').map((n, i) => <span key={i}>{n}</span>)}
        </div> : <strong>{lesson.endedAt ? '签到已结束' : offline ? '等待重连' : '签到已关闭'}</strong>}
        <div className="pca-group" title={lesson.groups[0].name + ' · ' + groups}>{lesson.groups[0].name}　·　{groups}</div>
      </div>
      {!lesson.endedAt && !offline && <div className="pca-actions">
        {code && <button type="button" aria-label="更换口令" disabled={saving} onClick={() => command('rotate')}>
          <RotateCw size="1.15em" />换口令
        </button>}
        <div />
        {pause}
        <button type="button" className="pca-primary" aria-label={code ? '关闭签到' : '开启签到'} disabled={saving}
          onClick={() => command(code ? 'close' : 'open')}>{code ? '结束签到' : '开启签到'}</button>
      </div>}
      <Warning notice={notice} />
      <div className="pca-stats">
        <div><b>到课进度</b><Count lesson={lesson} /><b>{percent}%</b></div>
        <progress max={lesson.total || 1} value={lesson.present} aria-label="出勤进度" />
        <small>{date.format(new Date(lesson.startedAt))} 开始{lesson.endedAt && ' · ' + date.format(new Date(lesson.endedAt)) + ' 结束'}</small>
      </div>
    </section>
    {!offline && <Roll {...panel} />}
  </div>;
}

function Footer({ lesson, onReturn, saving, remaining, open }: Props) {
  return <footer className="pca-footer">
    <span>{lesson.status === 'pending' ? '请勿重复申请' : lesson.groups.map(g => g.groupName).join('、')}
      {open && !lesson.endedAt && '　·　签到中 ' + remaining}
    </span>
    <span>已签到 <Count lesson={lesson} /></span>
    {onReturn && <button type="button" disabled={saving} onClick={onReturn}>返回课堂 <ChevronRight size="1.1em" /></button>}
  </footer>;
}

function Input(props: Props) {
  const { lesson, lessonTitle, saving, notice, checkIn, clearNotice, remaining, offline } = props;
  const [code, setCode] = useState('');
  return <div className="pca pca-student" data-error={!!notice}>
    <DesktopRibbon />
    <form data-draft={code ? '' : undefined} method="post" autoComplete="off" onSubmit={e => {
      e.preventDefault();
      if (code.length === 4 && !saving && !offline) checkIn(code);
    }}>
      <i className="pca-pet" aria-hidden="true" />
      <div className="pca-label">{notice ? lessonTitle || lesson.groups[0].name : '课堂签到'}</div>
      <h1>输入签到口令</h1>
      <label className="ls-digits ls-input">
        {[0,1,2,3].map(i => <span key={i} aria-hidden="true" className={i === code.length ? 'ls-focus' : ''}>{code[i]}</span>)}
        <input aria-label="四位签到口令" value={code} type="text" inputMode="numeric" pattern="[0-9]{4}" required
          aria-invalid={!!notice} aria-describedby={notice ? 'pca-alert' : undefined}
          autoComplete="off" readOnly={saving} maxLength={4} onFocus={e => e.currentTarget.select()}
          onChange={e => { setCode(e.target.value.replace(/[^0-9]/g, '')); clearNotice(); }} />
      </label>
      <Warning notice={notice} />
      <button type="submit" className="pca-primary" aria-label="确认签到" disabled={saving || offline || code.length !== 4}>
        {notice ? '重新签到' : <>确认签到 <CornerDownLeft size="1em" /></>}
      </button>
      {!notice && <div className="pca-count">已签到 <Count lesson={lesson} /><span><Clock3 size="1em" />{remaining}</span></div>}
    </form>
    {notice && <Footer {...props} />}
  </div>;
}

function Response(props: Props) {
  const { lesson, lessonTitle, notice, open, offline, saving, command } = props;
  const { status, endedAt } = lesson;
  const title = status === 'present' ? '已签到' : status === 'pending' ? '待审批' :
    status === 'rejected' ? '补签未通过' : endedAt ? '未到' : '签到已关闭';
  return <div className="pca pca-result">
    <section className="ls-response">
      <i className="pca-pet" aria-hidden="true" />
      <div className="pca-label">{lessonTitle || lesson.groups[0].name}</div>
      <h1 role="status">{status === 'pending' && !open ? '签到已结束' : title}</h1>
      {status === 'pending' && <>
        <div className="pca-pending"><Clock3 size="1.2em" />已申请，等待老师确认</div>
        <small>{!open && <><span>待审批</span> · </>}通过后会显示签到记录。</small>
      </>}
      {status === 'present' && <CircleCheck size="2em" />}
      {!endedAt && !open && status === 'absent' && <button className="pca-primary" type="button" disabled={saving || offline}
        onClick={() => command('request')}>申请补签</button>}
      <Warning notice={notice} />
    </section>
    <Footer {...props} />
  </div>;
}

export function DesktopAttendance(props: Props) {
  const { teacher, lesson, open } = props;
  if (teacher) return <Teacher key={lesson.id} {...props} />;
  const canCheck = !lesson.endedAt && open && lesson.status !== 'present' && lesson.status !== 'pending';
  return canCheck ? <Input key={lesson.id} {...props} /> : <Response {...props} />;
}
