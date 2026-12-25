import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  FileText,
  FolderClosed,
  Hand,
  MessageCircle,
} from 'lucide-react';
import type { AppState, LiveClassActions, LiveClassSession, ResourceFile, StudentProfile } from '../../types';
import type { StudentLiveTool } from '../mobile/StudentLiveClassView';
import type { StudentHomeView } from '../mobile/StudentHomeFlow';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { sharedWith } from '../../services/materialLibrary';
import { filesForLesson, pollCount } from '../../services/lesson';
import { useLessonField } from '../useLessonField';
import { ClassroomNav } from './DesktopShell';
import { WindowPane } from './CourseUI';
import { ProjectionControls, type Slide } from './Projection';
import { StudentCheckin, TeacherCheckin, Discussion } from './LiveAttendance';
import { QuickAnswer, QuickAsk } from './LivePoll';
import { LessonReview } from './LessonReview';

export type RoomProps = {
  state: AppState;
  actions: LiveClassActions;
  visible: boolean;
  back: () => void;
} & (
  | {
      student: StudentProfile;
      open: (v: StudentHomeView) => void;
      initial?: StudentLiveTool;
      ask: (q: string) => void;
    }
  | {
      student?: undefined;
      classId: string;
      open: (v: TeacherHomeView) => void;
      replace: (v: TeacherHomeView) => void;
      upload: (r: ResourceFile) => void;
    }
);
export type RoomData = RoomProps & { room: LiveClassSession; students: StudentProfile[]; ended: boolean };
type Tool = StudentLiveTool | 'recap' | 'quick_ask';
export type SummaryTab = 'notes' | 'doubts' | 'materials';

function Clock({ start }: { start: number }) {
  const [now, time] = useState(Date.now);
  useEffect(() => {
    const t = window.setInterval(() => time(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return (
    <time>
      {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </time>
  );
}
export function LiveRoom(props: RoomProps) {
  const { state, student } = props;
  const classId = student ? student.classId : props.classId;
  const cls = state.classes.find((c) => c.id === classId);
  const current = state.liveSession?.classId === classId ? state.liveSession : null;
  const room: LiveClassSession = current || {
    active: false,
    classId,
    className: cls?.name || '',
    room: cls?.room || '',
    courseName: state.opsConfig.courseTitle,
    lessonTitle: cls?.nextLesson.split('·').pop()?.trim() || state.opsConfig.courseTitle,
    startedAtMs: 0,
    presentIds: [],
    checkinOpen: false,
    checkinCode: '',
    activePoll: null,
    paceVotes: {},
    doubts: [],
    rollHistory: [],
    currentRollCall: null,
  };
  const ended =
    !room.active &&
    !!current &&
    (!!room.endedAtMs ||
      state.lessonRecaps?.some(
        (r) =>
          r.classId === classId &&
          r.lessonTitle === room.lessonTitle &&
          Date.parse(r.dateLabel.replace(' ', 'T')) >= Math.floor(room.startedAtMs / 60000) * 60000
      ));
  const students = state.students.filter((s) => s.classId === classId);
  return (
    <Classroom
      key={classId + ':' + room.startedAtMs}
      {...props}
      room={room}
      students={students}
      ended={!!ended}
    />
  );
}
function Classroom(data: RoomData) {
  const { room: r, students, state, student, actions: a, visible, back, ended } = data;
  const host = useContext(ClassroomNav);
  const teacher = !student;
  const who = student ? 'student' : 'teacher';
  const id = student?.id || '';
  const signed = r.presentIds.includes(id);
  const called = r.currentRollCall?.studentId === id && !r.currentRollCall.acknowledged;
  const poll = r.activePoll;
  const waiting = !!poll?.active && !poll.votes[id];
  const [tool, set] = useLessonField<Tool>(
    who + '.tool.' + r.startedAtMs,
    student
      ? data.initial ||
          (r.active && signed ? (called ? 'interact' : waiting ? 'quick_ans' : 'checkin') : 'checkin')
      : 'checkin'
  );
  const summary = teacher ? 'recap' : 'summary';
  const [section, tab] = useState<SummaryTab>('notes');
  const [finishing, finish] = useState(false);
  const [err, error] = useState('');
  const [composing, compose] = useLessonField('composing.' + r.startedAtMs, false);
  function review(v: SummaryTab) {
    set(summary);
    tab(v);
  }
  function end(quiz: boolean) {
    if (student) return;
    const mat =
      filesForLesson(state.resources, r.classId, r.lessonTitle)[0] ||
      state.resources.find((f) => sharedWith(f, 'class', r.classId));
    if (quiz && !mat) {
      error('本班暂无可用课件，请先在本节课件中上传。');
      return;
    }
    if (!a.endClass()) {
      error('未能保存复盘，请检查本机存储并重试。');
      return;
    }
    finish(false);
    if (quiz && mat)
      data.replace({
        level: 'quiz_setup',
        recapId:lessonId(r),
        ids: [mat.id],
        classId: r.classId,
        origin: 'lesson_post',
        lesson: r.lessonTitle,
        note: '本堂《' + r.lessonTitle + '》课后巩固训练',
      });
    else back();
  }
  const items: [Tool, string, typeof Hand, boolean][] = [
    ['checkin', '签到', CalendarCheck, teacher ? !!r.lateRequestIds?.length : !signed && r.checkinOpen],
    ['interact', '互动', Hand, teacher ? !!r.raisedHandIds?.length : called],
    [
      teacher ? 'quick_ask' : 'quick_ans',
      teacher ? '快问' : '快答',
      MessageCircle,
      teacher ? !!poll?.active : waiting,
    ],
    [summary, teacher ? '复盘' : '小结', BookOpen, false],
  ];
  const slide: Slide | null =
    !visible || !r.active || finishing
      ? null
      : tool === 'checkin' && r.checkinOpen
        ? { kind: 'code', code: r.checkinCode, course: r.courseName, group: r.className }
        : tool === 'quick_ask' && poll?.active && !composing
          ? {
              kind: 'poll',
              course: r.courseName,
              question: poll.question,
              choices: poll.options.map((o, i) => String.fromCharCode(65 + i) + '. ' + o.label),
            }
          : null;
  const shortcut = teacher ? '本节课件' : '本节资料';
  const nav =
    host &&
    visible &&
    createPortal(
      <>
        <button title="返回" aria-label="返回" onClick={back}>
          <ArrowLeft />
          <span>返回</span>
        </button>
        <hr />
        {items.map(([value, text, Icon, notice]) => (
          <button
            key={value}
            aria-current={tool === value ? 'page' : undefined}
            aria-label={text}
            title={text}
            onClick={() => set(value)}
          >
            <Icon />
            <span>{text}</span>
            {notice && r.active && <b className="pc-dot" />}
          </button>
        ))}
        <button
          className="lc-jump"
          aria-label={shortcut}
          title={shortcut}
          onClick={() => review('materials')}
        >
          <FolderClosed />
          <span>{shortcut}</span>
        </button>
      </>,
      host
    );
  const body =
    teacher && !r.active ? (
      <div className="lc-idle">
        <i />
        <h1>{ended ? '本堂课已结束' : '当前班级未开课'}</h1>
        <button className="cu-btn main" onClick={back}>
          返回
        </button>
      </div>
    ) : tool === 'checkin' ? (
      student ? (
        <StudentCheckin {...data} review={review} />
      ) : (
        <TeacherCheckin {...data} />
      )
    ) : tool === 'interact' ? (
      <Discussion {...data} />
    ) : tool === 'quick_ans' ? (
      <QuickAnswer {...data} />
    ) : tool === 'quick_ask' ? (
      <QuickAsk {...data} composing={composing} compose={compose} />
    ) : (
      <LessonReview {...data} section={section} tab={tab} />
    );
  return (
    <div className="lc-room">
      {nav}
      <header className="lc-title">
        <strong title={r.courseName}>{r.courseName}</strong>
        <span>/</span>
        <strong title={r.className}>{r.className}</strong>
        <small title={r.lessonTitle}>{r.lessonTitle}</small>
        <div className="lc-status" data-active={r.active}>
          <i />
          {r.active ? teacher ? <Clock start={r.startedAtMs} /> : '上课中' : ended ? '已下课' : '候课中'}
        </div>
        {teacher && (
          <ProjectionControls
            slide={slide}
            identity={r.startedAtMs + '-' + (tool === 'checkin' ? 'code' : poll?.id)}
          />
        )}
        {teacher && r.active && (
          <button
            className="cu-btn lc-end"
            onClick={() => {
              error('');
              finish(true);
            }}
          >
            下课
          </button>
        )}
      </header>
      {body}
      {finishing && r.active && (
        <WindowPane title="结束本堂授课？" close={() => finish(false)}>
          <h3>
            {r.courseName}　/　{r.className}
          </h3>
          <div className="lc-totals">
            <div>
              <b>
                {r.presentIds.length} / {students.length}
              </b>
              出勤
            </div>
            <div>
              <b>{r.rollHistory.length} 次</b>互动
            </div>
            <div>
              <b>{pollCount(poll)} 份</b>本轮快答
            </div>
          </div>
          <p>保存考勤、互动和所有快问记录。巩固练习需审题后发放。</p>
          {err && <p role="alert">{err}</p>}
          <button className="cu-btn main" onClick={() => end(true)}>
            下课并布置课后巩固
            <ArrowRight />
          </button>
          <button className="cu-btn" onClick={() => end(false)}>
            <FileText />
            仅保存复盘并下课
          </button>
          <button onClick={() => finish(false)}>取消</button>
        </WindowPane>
      )}
    </div>
  );
}
import {lessonId} from '../../services/lesson';
