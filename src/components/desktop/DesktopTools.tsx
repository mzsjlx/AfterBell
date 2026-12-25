import { useState, useEffect, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  Copy,
  FileText,
  GraduationCap,
  LibraryBig,
  NotebookPen,
  Palette,
  SquarePen,
  Target,
  ChartPie,
  Users,
  ClipboardCheck,
  type LucideIcon,
} from 'lucide-react';
import {
  AfterBellSettingsViews,
  STANDARD_GENERAL_SERVICE_ENTRIES as services,
  type ServiceRoute,
} from '../mobile/AfterBellSettingsViews';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { themeNames, usePreferences } from '../../preferences';
import type { AppState, StudentProfile } from '../../types';
import { lectures } from '../../services/progress';
import { resolveStudentPkgStatus } from '../mobile/StudentHomeFlow';
import { Trail } from './CourseUI';

type Tool = '研学实践' | '同问答疑' | '消息' | '小铃' | '个人中心' | '设置';
export function useTools(teacher = false, initial: Tool | null = null) {
  const { desktop } = usePreferences();
  const [area, show] = useState<Tool | null>(desktop ? initial : null);
  useEffect(() => {
    if (!desktop) show(null);
  }, [desktop]);
  const leave = () => show(null);
  return {
    area,
    show,
    leave,
    actions: {
      community: () => show(teacher ? '同问答疑' : '研学实践'),
      messages: () => show('消息'),
      assistant: () => show('小铃'),
      profile: () => show('个人中心'),
      settings: () => show('设置'),
    },
    display: (page: ReactNode) => (area ? { name: area, leave, page } : undefined),
  };
}
export function Return({ back }: { back: () => void }) {
  return (
    <button className="cu-icon" aria-label="返回" onClick={back}>
      <ArrowLeft />
    </button>
  );
}
export function CopyText({ value, label = '复制' }: { value: string; label?: string }) {
  const [note, set] = useState('');
  useEffect(() => {
    if (note) {
      const timer = setTimeout(() => set(''), 2000);
      return () => clearTimeout(timer);
    }
  }, [note]);
  return (
    <button
      className="de-copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set('已复制');
        } catch {
          set('请手动复制');
        }
      }}
    >
      {note === '已复制' ? <Check /> : <Copy />}
      {note || label}
    </button>
  );
}
type AccountProps = {
  state: AppState;
  student?: StudentProfile;
  area: Tool;
  show: (v: Tool) => void;
  back: () => void;
  switchRole?: () => void;
  items: { key: string; label: string; onClick: () => void }[];
  primary: () => void;
  pending: () => void;
  count: number;
};
type Category = Exclude<ServiceRoute['level'], 'faq_detail'>;
const icons: Record<string, LucideIcon> = {
  courses: GraduationCap,
  materials: LibraryBig,
  homework: SquarePen,
  notes: BookOpen,
  mistakes: ClipboardCheck,
  report: ChartNoAxesColumn,
  members: Users,
};
const parentOf: Partial<Record<ServiceRoute['level'], Category>> = {
  bind_phone: 'account_security',
  change_password: 'account_security',
  devices: 'account_security',
  dnd_schedule: 'notifications',
  font_size: 'general_settings',
  storage_cache: 'general_settings',
  permissions: 'privacy',
  privacy_policy: 'privacy',
  faq_detail: 'help_feedback',
  feedback_form: 'help_feedback',
  about_features: 'about',
  about_terms: 'about',
  about_changelog: 'about',
};
export function Account({
  state,
  student,
  area,
  show,
  back,
  switchRole,
  items,
  primary,
  pending,
  count,
}: AccountProps) {
  const { theme, openTheme } = usePreferences();
  const teacher = !student,
    profile = area === '个人中心';
  const [stack, save] = useState<ServiceRoute[]>([]);
  const name = student?.name || state.opsConfig.teacherName;
  const code = student?.studentNo || 'T-' + state.opsConfig.inviteCode;
  const role = teacher ? '教师' : '学生';
  const subtitle = student
    ? [student.major, state.classes.find((c) => c.id === student.classId)?.name].filter(Boolean).join('　·　')
    : state.opsConfig.courseTitle +
      '　·　' +
      state.classes.length +
      ' 个教学班　·　' +
      state.students.length +
      ' 名学生';
  const courseTasks = state.taskPackages.filter(
    (t) => !student || !t.classId || t.classId === student.classId
  );
  const numbers: Record<string, string> = {
    materials: teacher ? state.resources.length + ' 份' : '',
    notes: lectures(state, student?.classId).length + ' 讲',
    homework: courseTasks.length + ' 份',
    mistakes: student
      ? courseTasks.filter((p) => resolveStudentPkgStatus(p, student.id).stage === 'graded').length + ' 份'
      : state.students.length + ' 人',
  };
  const rule = teacher ? '评分权重与助教规则' : '学习目标与偏好';
  const nav = [
    { key: 'teaching_rules' as const, label: rule, icon: teacher ? ChartPie : Target },
    ...services,
  ];
  const go = (level: Category) => save([{ level }]);
  const pop = () => save((s) => s.slice(0, -1));
  const changeRole = switchRole && (
    <button className="cu-btn" onClick={switchRole}>
      <ArrowLeftRight />
      切换至{teacher ? '学生' : '教师'}端
    </button>
  );
  const face = (
    <img className="de-face" src={`${STUDENT_ASSET_BASE}/avatar-${teacher ? 'zhou' : 'lin'}.png`} alt="" />
  );
  const themeLink = (
    <button className="de-line" onClick={openTheme}>
      <Palette />
      个性化<small>{themeNames[theme]}</small>
      <ChevronRight />
    </button>
  );
  const row = (key: Category) => {
    const item = nav.find((s) => s.key === key)!;
    return (
      <button className="de-line" key={key} onClick={() => go(key)}>
        <item.icon />
        {item.label}
        <ChevronRight />
      </button>
    );
  };
  if (stack.length) {
    const current = stack.at(-1)!.level;
    const group = parentOf[current] || current;
    return (
      <AfterBellSettingsViews
        userName={name}
        userCode={code}
        role={teacher ? 'teacher' : 'student'}
        stack={stack}
        onPush={(r) => save((s) => [...s, r])}
        onPop={pop}
        onSwitchRole={switchRole}
        desktopLayout={(body, titles, previous) => (
          <>
            <Trail
              back={previous}
              items={[
                [area, () => save([])],
                ...stack.map((r, i): [string, (() => void)?] => [
                  titles[r.level],
                  i < stack.length - 1 ? () => save((s) => s.slice(0, i + 1)) : undefined,
                ]),
              ]}
            />
            <div className="de-settings">
              <aside className="pg-scroll">
                <div className="de-id">
                  {face}
                  <div>
                    <b>{name}</b>
                    <small>
                      {role} · {code}
                    </small>
                  </div>
                </div>
                {themeLink}
                {nav.map((item) => (
                  <button
                    key={item.key}
                    className="de-line"
                    aria-current={item.key === group ? 'page' : undefined}
                    onClick={() => go(item.key as Category)}
                  >
                    <item.icon />
                    {item.label}
                  </button>
                ))}
              </aside>
              <section className="de-detail" data-page={current}>
                {body}
              </section>
            </div>
          </>
        )}
      />
    );
  }
  return (
    <>
      <header className="cu-head">
        <Return back={back} />
        <h1>{area}</h1>
        <div className="cu-end">{changeRole}</div>
      </header>
      <div className="pg-scroll de-account">
        {profile ? (
          <section className={'de-identity' + (teacher ? ' teacher' : '')}>
            <div>
              <h1>
                {name}
                <small>{role}</small>
              </h1>
              <p>{subtitle}</p>
              <div>
                {student ? '学号' : '教工号'} {code} <CopyText value={code} label="复制账号" />
              </div>
            </div>
            <div className="de-mascot" />
          </section>
        ) : (
          <button className="de-id" onClick={() => show('个人中心')}>
            {face}
            <div>
              <b>{name}</b>
              <small>
                {role}　·　{code}
              </small>
            </div>
            <span>
              个人中心 <ChevronRight />
            </span>
          </button>
        )}
        <div className="de-pair">
          {profile ? (
            <>
              <section>
                <div className="pg-row">
                  <h2>{teacher ? '教学空间' : '学习空间'}</h2>
                  <button onClick={pending}>
                    {count} 份{teacher ? '待过目' : '待提交'} <ChevronRight />
                  </button>
                </div>
                <button className="de-primary" onClick={primary}>
                  {teacher ? <ChartNoAxesColumn /> : <NotebookPen />}
                  <div>
                    <h3>{teacher ? '平时分台账' : '我的学情档案'}</h3>
                    <small>
                      {teacher ? '成绩构成　·　学生表现　·　导出' : '平时分　·　章节掌握　·　表现记录'}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
                <div className="de-shortcuts">
                  {items.map((i) => {
                    const Icon = icons[i.key] || FileText;
                    return (
                      <button key={i.key} className="de-line" onClick={i.onClick}>
                        <Icon />
                        {i.label}
                        <small>{numbers[i.key]}</small>
                        <ChevronRight />
                      </button>
                    );
                  })}
                </div>
              </section>
              <section>
                <div className="pg-row">
                  <h2>个人偏好</h2>
                  <button onClick={() => show('设置')}>
                    全部设置 <ChevronRight />
                  </button>
                </div>
                {themeLink}
                {nav.map((n) => row(n.key as Category))}
              </section>
            </>
          ) : (
            <>
              <section>
                <h2>个性化</h2>
                <button className="de-theme" onClick={openTheme}>
                  <div>
                    <small>当前外观</small>
                    <h2>{themeNames[theme]}</h2>
                  </div>
                  <div className="de-mascot" />
                  <ChevronRight />
                </button>
                {row('teaching_rules')}
                {row('notifications')}
                {row('general_settings')}
              </section>
              <section>
                <h2>账号</h2>
                {row('account_security')}
                {row('privacy')}
                <h2 className="pg-gap">支持</h2>
                {row('help_feedback')}
                {row('about')}
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
