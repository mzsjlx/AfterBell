import type { BellSessions } from './MobileBell';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MobileProfile } from './MobileProfile';
import { preferenceTitles } from './mobile-pref-titles';
import { MobilePageBar, MobileTabBar, type MobileTab } from './MobileChrome';
import { MobilePicker, MobileStart, type CourseChoice } from './MobileStart';
import { useMobileViewport, useViewPosition } from './mobile-navigation';
import {
  Bot, CloudOff, MessageCircle, FlaskConical, ChartNoAxesCombined, ClipboardCheck,BadgeCheck, BookOpen, Check, ChevronLeft, ChevronRight, Copy, GraduationCap, IdCard, KeyRound,
  LogOut, Mail, MonitorSmartphone, Plus, Repeat2, Shield, Smartphone, SwatchBook, UserRound,
  UserRoundMinus, CalendarDays, Landmark, Library, NotebookPen, LayoutGrid, type LucideIcon,
} from 'lucide-react';
import { Admin } from './Admin';
import { AndroidTrialInfo, trialVersion } from './AndroidTrial';
import { Academics, Dashboard } from './Academics';
import { useMessages } from './message-data';
import { PreferenceEffects } from './preference-device';
import './preferences.css';
import { Ledger } from './Ledger';
import { Reviews } from './Reviews';
import { TeacherPapers } from './TeacherPapers';
import { StudentPapers } from './StudentPapers';
import { LiveShortcut } from './Lessons';
import { Drafts, hasClassroomDraft, type ClassroomDrafts } from './activity';
import type { Group, Navigate, Route } from './study';
import type { Controls, Member, User } from './auth';
import { Devices, SecurityForm } from './Security';
import { Field, read, Submit } from './Fields';
import { Brand, type Appearance, ThemeButton } from './Appearance';

const MobileBell = lazy(async () => ({ default: (await import('./MobileBell')).MobileBell }));
const Agent = lazy(async () => ({ default: (await import('./Agent')).Agent }));
const Messages = lazy(async () => ({ default: (await import('./Messages')).Messages }));
const Research = lazy(async () => ({ default: (await import('./Research')).Research }));
const Preferences = lazy(async () => ({ default: (await import('./Preferences')).Preferences }));

const titles = {
  features: '功能介绍', changelog: '版本更新日志', terms: '用户服务协议',
  personal: '个人资料', settings: '设置', about: '关于铃后', home: '个人中心', spaces: '切换身份', invite: '加入学校', preferences: '个性化',
  security: '账号与安全', bind: '绑定手机', password: '修改登录密码', devices: '登录设备管理',
  remove: '申请注销', courses: '全部课程', admin: '学校管理', schedule: '我的课表', assistant: '小铃', agent: '小铃工作台',
  roster: '班级成员', student: '成员详情', detail: '课程详情', create: '创建课程', enroll: '加入课程',
  lesson: '我的课堂', history: '课堂记录', materials: '资料库', material: '资料详情', upload: '上传资料',
  messages: '消息中心', research: '实验与研学', reviews: '作业批阅', ledger: '成绩与学情',
  papers: '我的作业', compose: '命题与审阅', issued: '发放详情', answer: '练习详情',
};
type Page = keyof typeof titles;
const sections: Partial<Record<Page, Page>> = {
  agent: 'assistant', bind: 'security', password: 'security', devices: 'security', remove: 'security', invite: 'spaces',
};
const navigation: [Page, string, LucideIcon][] = [
  ['home', '个人中心', UserRound], ['spaces', '身份管理', IdCard],
  ['security', '登录安全', Shield], ['preferences', '外观', SwatchBook],
];
const roleNames = { teacher: '教师', student: '学生', admin: '学校管理员' };

function Row({ icon: Icon, label, detail, onClick, disabled = false }: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return <button className="acc-row" type="button" aria-label={label} onClick={onClick} disabled={disabled}>
    <Icon size={20} />
    <span className="acc-row-copy">{label}</span>
    {detail && <span className="acc-value">{detail}</span>}
    <ChevronRight className="acc-arrow" size={17} />
  </button>;
}

function Profile({ user, notify }: { user: User; notify: Controls['notify'] }) {
  const member = user.active;
  return <article className={'profile ' + (member?.role === 'teacher' ? 'teacher' : '')}>
    <div>
      <small>{member ? member.workspaceName + ' · ' + roleNames[member.role] : '我的账号'}</small>
      <strong>{user.name}</strong>
      {member?.number ? <button type="button" aria-label="复制编号" onClick={async () => {
        try {
          await navigator.clipboard.writeText(member.number);
          notify('编号已复制');
        } catch {
          notify('请长按编号手动复制');
        }
      }}>
        <span>{member.role === 'student' ? '学号' : member.role === 'teacher' ? '工号' : '编号'} {member.number}</span>
        <Copy size={15} />
      </button> : <span>{user.account || user.phone}</span>}
    </div>
    <i className="pet" aria-hidden="true" />
  </article>;
}

function Spaces({ user, auth, invite, back, enroll, confirmChange, mobile }: {
  mobile: boolean;
  user: User; auth: Controls; invite: () => void; back: () => void; enroll: () => void;
  confirmChange: (message: string, always?: boolean) => boolean;
}) {
  const active = mobile && user.active;
  function switchMember({ memberId, role }: Member) {
    if (!confirmChange('确认切换身份？')) return;
    auth.post('switch', { memberId, role }, () => auth.notify('身份已切换'));
  }
  return <>
    {user.members.length ? <>
      {active && <section className="acc-pass space-pass">
        <div><IdCard size={18}/>当前身份 · {roleNames[active.role]}</div>
        <strong>{active.workspaceName}</strong>
        <span>{user.name}{active.number && '　'+active.number}</span>
        <i className="letter-pet pose-medal" aria-hidden="true"/>
      </section>}
      <h2>我的空间</h2>
      <div className="acc-group">
        {user.members.map(member => {
          const selected = member.memberId === user.active?.memberId && member.role === user.active?.role;
          const Icon = !mobile || member.role==='student' ? GraduationCap : member.role==='admin' ? Landmark : NotebookPen;
          return <button className="acc-row" key={member.memberId + member.role} type="button"
            onClick={() => switchMember(member)} aria-pressed={selected} disabled={selected || auth.busy}>
            <Icon size={21} />
            <span className="acc-row-copy">
              {member.workspaceName}
              <small>{roleNames[member.role]} {member.number}</small>
            </span>
            {selected ? <Check size={18} /> : <ChevronRight size={18} />}
          </button>;
        })}
      </div>
    </> : <div className="welcome">
      <i className="pet" aria-hidden="true" />
      <strong>你好，{user.name}</strong>
      <p>选择一个空间，开始使用铃后。</p>
    </div>}
    <h2>添加空间</h2>
    <div className="acc-group">
      <Row icon={Mail} label="加入学校" detail="使用邀请码" onClick={invite} />
      <Row icon={BookOpen} label="加入课程" detail="选课邀请码" onClick={enroll} />
      <Row icon={Plus} label="创建个人空间" disabled={auth.busy} onClick={() => {
        if (confirmChange('确认创建个人教学空间？学校内的身份保持不变。', true)) {
          auth.post('personal', {}, () => auth.notify('已进入个人空间'));
        }
      }} />
    </div>
    {user.active && <button type="button" className="acc-link" disabled={auth.busy} onClick={() => {
      if (confirmChange('确认退出当前空间？将保留成员资格，稍后可重新选择。', true)) auth.post('leave', {});
    }}>退出当前空间</button>}
    {!user.members.length && <button className="acc-link" type="button" onClick={back}>稍后再说</button>}
  </>;
}

function MailAlerts({auth,change}: {auth:Controls;change:(value:number)=>void}) {
  const {data} = useMessages<{alerts:number}>(auth,'list',{alertsOnly:true});
  useEffect(() => { change(data?.alerts ?? 0); }, [data,change]);
  return null;
}

export function Account({ auth, user, appearance }: {
  auth: Controls;
  user: User;
  appearance: Appearance;
}) {
  const [page, setPage] = useState<Page>(user.active ? 'home' : 'spaces');
  const [routes, setRoutes] = useState<Route[]>([]);
  const [entry, setEntry] = useState<Page>('home');
  const route = routes.at(-1);
  // Direct shortcuts and the settings hub can open the same account detail.
  // Keep that entry stack independent of academic routes and of the PC menu.
  const accountPath = useRef<Page[]>([]);
  const [drafts] = useState<ClassroomDrafts>(() => new Map());
  const [bellDrafts] = useState<BellSessions>(() => new Map());
  const [mailDrafts] = useState(() => new Map<string, string>());
  const [alerts, setAlerts] = useState(0);
  const badge = alerts && page !== 'messages' ?
    <b className="mail-alert" aria-hidden="true">{alerts > 99 ? '99+' : alerts}</b> : null;
  const studying = user.active && user.active.role !== 'admin';
  const narrow = useMobileViewport();
  const mobile = narrow && !!studying;
  const [tab, setTab] = useState<MobileTab>('home');
  const [choice, choose] = useState<CourseChoice>({offset:0});
  const [detail, showDetail] = useState<Group>();
  const [sheet, setSheet] = useState<'courses'|'appearance'>();
  useEffect(()=>{ if (!mobile) setSheet(undefined); },[mobile]);
  // Only non-sensitive route state is retained. Account is keyed by session, member and role.
  const roots = useRef<Partial<Record<MobileTab,Route>>>({});
  const search = useRef(false);
  const menu = [...navigation];
  if (studying) menu.splice(1, 0, ['courses', '课程书架', BookOpen], ['schedule', '课表安排', CalendarDays]);
  if (user.active?.role === 'admin') menu.splice(1, 0, ['admin', '教务工作台', Landmark]);
  if (user.active) menu.splice(studying ? 3 : 2, 0, ['materials', '资料中心', Library]);
  if (studying) menu.splice(4, 0, ['papers', user.active?.role === 'teacher' ? '试卷管理' : '作业练习', NotebookPen]);
  const content = useRef<HTMLDivElement>(null);
  if (studying) menu.splice(5, 0, ['ledger', user.active?.role === 'teacher' ? '成绩台账' : '我的学情', ChartNoAxesCombined]);
  if (user.active?.role === 'teacher') menu.splice(5, 0, ['reviews', '作业批阅', ClipboardCheck]);
  if (studying) menu.splice(menu.findIndex(item => item[0] === 'spaces'), 0,
    ['research', '实验与研学', FlaskConical], ['messages', '消息中心', MessageCircle], ['agent','小铃助手',Bot]);
  const home = page === 'home';
  const parent = sections[page] || 'home';
  const paperPage = ['papers', 'compose', 'issued', 'answer'].includes(page);
  const activeMenu = paperPage ? 'papers' :
    page === 'materials' || page === 'material' || page === 'upload'
    ? 'materials' : routes[0]?.page || sections[page] || page;
  const profile = mobile && home && tab==='profile';
  const start = mobile && home && !profile;
  const profileDetail = page==='personal' || page==='settings' || page==='about' ||
    page==='features' || page==='changelog' || page==='terms';
  const accountDetail = mobile && (profileDetail || ['spaces','invite','security','devices','bind','password','remove','preferences'].includes(page));
  const bell = mobile && page==='assistant' && !route?.tool;
  const dock = mobile && (home || routes.length === 1 && page===tab &&
    (bell || page==='messages' && !route?.room && !route?.messageTab));
  const studentLearning = mobile && user.active?.role==='student' && ['ledger','history','research'].includes(page);
  const teacherLearning = mobile && user.active?.role==='teacher' && ['ledger','history','research'].includes(page);
  const researchDock = studentLearning && page==='research' && !route?.lessonId &&
    (!route?.researchTab || ['projects','questions'].includes(route.researchTab));
  const remember = useViewPosition(mobile,dock || researchDock,content,tab,page,route);
  const toggleAppearance = () => appearance.choose(appearance.theme==='sunny'?'studio':'sunny');
  useLayoutEffect(() => {
    if (search.current && page==='courses') {
      search.current=false;
      content.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus({preventScroll:true});
    }
  }, [page]);

  function hasDraft() {
    return [...(content.current?.querySelectorAll<HTMLInputElement>('[data-draft] input:not([type=checkbox]),[data-draft] textarea') ?? [])]
      .some(input => input.value.length > 0 && (input.type !== 'time' || input.value !== input.defaultValue));
  }

  function paperWarning() {
    return content.current?.querySelector<HTMLElement>('[data-paper-leave]')?.dataset.paperLeave;
  }

  function confirmLeave() {
    const message = paperWarning() || (hasDraft() && '输入尚未提交，确认放弃并离开？');
    return !message || window.confirm(message);
  }

  // Classroom drafts survive navigation but belong exclusively to this identity.
  function confirmChange(message: string, always = false) {
    if ([...bellDrafts.values()].some(chat=>chat.draft))
      return window.confirm(message+'未发送的小铃提问和其他本机草稿将被清除。');
    if (mailDrafts.size) return window.confirm(message + (hasClassroomDraft(drafts)
      ? '未发送的消息和未提交的课堂草稿都会被清除。' : '未发送的消息草稿会被清除。'));
    if (hasClassroomDraft(drafts)) return window.confirm(message + '未提交的课堂草稿会被清除。');
    return !always || window.confirm(message);
  }

  const go: Navigate = (next, replace) => {
    if (auth.busy) return;
    if (page === 'lesson' && next.page !== 'lesson' && hasDraft() &&
      !window.confirm('口令尚未提交，确认离开课堂？')) return;
    const warning = paperWarning();
    if (warning && !window.confirm(warning)) return;
    const sameReport = studentLearning && replace && route?.page==='ledger' && next.page==='ledger' && route.groupId===next.groupId;
    remember(!!sameReport, sameReport ? next : undefined);
    if (!route) setEntry(page);
    setRoutes(history => {
      const rest = replace ? history.slice(0, -1) : history;
      const nested = ['assistant','reviews','ledger','messages','research','preferences'].includes(next.page) ||
        ((teacherLearning || studentLearning) && next.page==='history');
      return [...(rest.at(-1)?.page === next.page && !nested ? rest.slice(0, -1) : rest), next];
    });
    setPage(next.page);
  };

  function back() {
    if (dock && tab!=='home') return selectTab('home');
    if (!route) return move((mobile && accountPath.current.at(-1)) || parent, true);
    if (!confirmLeave()) return;
    remember(true);
    setPage(routes.at(-2)?.page || entry);
    setRoutes(routes.slice(0, -1));
  }

  function selectTab(next: MobileTab) {
    if (auth.busy || (next===tab && !researchDock && !bell) || !confirmLeave()) return;
    const visit = () => {
      remember(true);
      if (route && dock && tab!=='assistant') roots.current[tab]=route;
      setTab(next);
      setEntry('home');
      if (next==='messages' || next==='assistant') {
        setRoutes([roots.current[next] ?? {page:next}]);
        setPage(next);
      } else {
        setRoutes([]);
        setPage('home');
      }
    };
    if (next==='messages' || next==='assistant') auth.refresh(visit);
    else visit();
  }

  function move(next: Page, returning=false) {
    if (auth.busy || next === page) return;
    if (!confirmLeave()) return;
    remember(returning);
    if (!mobile) setTab('home');
    if (!mobile || next==='home') accountPath.current=[];
    else if (returning) accountPath.current.pop();
    else if (profile || accountDetail) accountPath.current.push(page);
    auth.notify('');
    if (next === 'courses' || next === 'schedule' || next === 'materials' || next === 'papers' || next === 'ledger' || next === 'reviews' ||
      next === 'messages' || next === 'research' || next === 'agent') {
      auth.refresh(() => {
        setEntry('home');
        setRoutes([{ page: next, ...(next === 'materials' && {
          library: user.active?.role === 'teacher' ? 'personal' as const : 'school' as const,
        }) }]);
        setPage(next);
      });
      return;
    }
    setRoutes([]);
    setPage(next);
  }

  function logout() {
    const warning = paperWarning();
    if (!confirmChange(warning ? '即将退出登录。' + warning :
      hasDraft() ? '输入尚未提交，确认放弃并退出登录？' : '确认退出当前账号？', true)) return;
    auth.post('logout', {});
  }

  const returnToLesson: Navigate = next => {
    if (auth.busy || hasDraft() && !window.confirm('输入尚未提交，确认离开并回到课堂？')) return;
    go(next);
  };

  const logoutButton = <button type="button" className="logout" onClick={logout} disabled={auth.busy}>
    <LogOut size={19} />退出登录
  </button>;

  function view(): ReactNode {
    if ((mobile || profileDetail) && user.active && ((page==='home' && profile) || page==='security' || profileDetail))
      return <MobileProfile {...{page,user,auth,go,move,appearance,choice}} member={user.active}
        theme={()=>mobile?setSheet('appearance'):move('preferences')} logout={logoutButton}/>;
    if (route && bell) return <MobileBell drafts={bellDrafts} {...{auth,user,route,go,back,choice}} studio={appearance.theme==='studio'}/>;
    if (route?.page === 'agent' && studying) return <Agent {...{auth,user,route,go,mobile}} />;
    if (route?.page === 'messages' && studying) return <Messages {...{auth,user,route,go,back,mobile}}
      studio={appearance.theme==='studio'} rootTab={dock} onAppearance={toggleAppearance} drafts={mailDrafts} />;
    if (route?.page === 'research' && studying) return <Research {...{auth,user,route,go,back}} onAppearance={toggleAppearance} />;
    if (route?.page === 'preferences' && route.preferenceTab)
      return <Preferences key={route.preferenceTab} {...{auth,user,route,go,back,mobile}} theme={appearance.theme} />;
    if (route?.page === 'ledger' && studying) return <Ledger {...{auth,user,route,go,back}} onAppearance={toggleAppearance} />;
    if (route?.page === 'reviews' && studying) return <Reviews key={route.recipientId || 'roster'} {...{auth,user,route,go,back}} onAppearance={toggleAppearance} />;
    if (route && paperPage) {
      if (user.active?.role === 'teacher') return <TeacherPapers {...{ auth, user, route, go, back }} previousRoute={routes.at(-2)} onAppearance={toggleAppearance} />;
      if (user.active?.role === 'student') return <StudentPapers {...{ auth, user, route, go, back }} onAppearance={toggleAppearance} />;
      return null;
    }
    if (route && route.page !== 'preferences') {
      // Keep the stored route (including its scroll position). A home search can
      // outlive a change of course in the picker, unlike a plain catalog search.
      const current = mobile && route.page==='courses' && route.initialGroup && choice.id && choice.id!==route.initialGroup
        ? {...route,initialGroup:choice.id} : route;
      return <Academics auth={auth} user={user} go={go} route={current} previousRoute={routes.at(-2)}
        back={back} onAppearance={toggleAppearance} showDetail={showDetail} openCourses={()=>setSheet('courses')} />;
    }
    switch (page) {
      case 'admin':
        return user.active?.role === 'admin' && <Admin auth={auth} member={user.active} />;
      case 'home':
        if (start) return <MobileStart {...{auth,user,appearance,go,choice,choose,selectTab}}
          unread={alerts} onAppearance={toggleAppearance} onCourses={()=>setSheet('courses')}
          onSearch={()=>{search.current=true; go({page:'courses',courseSearch:true,initialGroup:choice.id});}} />;
        return <>
          <Profile user={user} notify={auth.notify} />
          {studying && <div className="mobile-community">
            <button type="button" onClick={() => move('messages')}><MessageCircle size={18} />消息中心{badge}</button>
            <button type="button" onClick={() => move('research')}><FlaskConical size={18} />实验与研学</button>
          </div>}
          {studying && <Dashboard auth={auth} user={user} go={go} />}
          {user.active?.role === 'admin' && <>
            <h2>教务</h2>
            <div className="acc-group">
              <Row icon={Landmark} label="学校管理" onClick={() => move('admin')} />
              <Row icon={Library} label="学校资料" onClick={() => go({ page: 'materials', library: 'school' })} />
            </div>
          </>}
          <h2>设置</h2>
          <div className="acc-group">
            <Row icon={Shield} label="账号与安全" detail={user.phone || '未绑定手机'} onClick={() => move('security')} />
            <Row icon={Repeat2} label="切换身份" detail={user.active ? roleNames[user.active.role] : '选择空间'}
              onClick={() => move('spaces')} />
            <Row icon={SwatchBook} label="个性化" detail={appearance.label}
              onClick={() => move('preferences')} />
            <AndroidTrialInfo account />
          </div>
          <div className="mobile-logout">{logoutButton}</div>
        </>;
      case 'spaces':
        return <Spaces mobile={mobile} user={user} auth={auth} invite={() => move('invite')} back={() => move('home')}
          enroll={() => go({ page: 'enroll' })} confirmChange={confirmChange} />;
      case 'invite':
        return <form data-draft method="post" onSubmit={event => {
          event.preventDefault();
          if (!confirmChange('确认加入学校并切换身份？')) return;
          auth.post('join', { invite: read(event.currentTarget)('invite').trim() }, () => auth.notify('已加入学校'));
        }}>
          <fieldset disabled={auth.busy}>
            <p className="info"><Mail size={20} />请填写学校发给你的邀请码。</p>
            <Field label="邀请码" name="invite" type="password" minLength={16} maxLength={128} autoComplete="off" />
            <Submit>确认加入</Submit>
          </fieldset>
        </form>;
      case 'security':
        return <>
          <div className="account-summary">
            <BadgeCheck size={25} />
            <div><strong>{user.name}</strong><small>{user.account || user.phone}</small></div>
          </div>
          <h2>登录方式</h2>
          <div className="acc-group">
            <Row icon={Smartphone} label="绑定手机" detail={user.phone || '未绑定'} onClick={() => move('bind')} />
            <Row icon={KeyRound} label="修改登录密码" detail={user.hasPassword ? '已设置' : '未设置'}
              onClick={() => move('password')} />
          </div>
          <h2>登录管理</h2>
          <div className="acc-group">
            <Row icon={MonitorSmartphone} label="登录设备管理" detail={user.personal ? '个人设备' : '公共设备'}
              onClick={() => move('devices')} />
            <Row icon={UserRoundMinus} label="申请注销" disabled={user.deletionRequested}
              detail={user.deletionRequested ? '已申请' : undefined} onClick={() => move('remove')} />
          </div>
        </>;
      case 'devices':
        return <Devices auth={auth} mobile={mobile} />;
      case 'bind':
      case 'password':
      case 'remove':
        return <SecurityForm key={page} page={page} user={user} auth={auth} mobile={mobile}
          done={message => { if (mobile) accountPath.current.pop(); setPage('security'); auth.notify(message); }} />;
      case 'preferences':
        return <>{!mobile && <div className="preferences">
          {(['sunny', 'studio'] as const).map(theme =>
            <button key={theme} type="button" aria-pressed={theme === appearance.theme}
              data-preview={theme} onClick={() => appearance.choose(theme)}>
              <div><i className="pet" aria-hidden="true" /></div>
              <span>{theme === 'sunny' ? '晴日' : '光序'}{theme === appearance.theme && <Check size={19} />}</span>
            </button>)}
        </div>}<Preferences {...{auth,user,go,back,mobile}} theme={appearance.theme} route={route ?? {page:'preferences'}} /></>;
    }
  }

  const title = page === 'reviews' && user.active?.role === 'student' ? '批阅与历史' :
    page === 'papers' && user.active?.role === 'teacher' ? '题库与作业' :
    page === 'materials' && route?.library === 'tool' ? '小铃检索' :
    page === 'upload' && route?.materialId ? '上传新版本' :
    page === 'spaces' && !user.members.length ? '选择空间' :
    mobile && page==='preferences' ? preferenceTitles[route?.preferenceTab ?? ''] || '通用设置' :
    profile ? '我的' : home && studying ? (user.active?.role === 'teacher' ? '教学首页' : '学习首页') : titles[page];
  const course = page==='detail' && detail?.id===route?.groupId ? detail : undefined;
  const catalog = route && (page==='courses' || page==='schedule');
  const studentCatalog = catalog && user.active?.role === 'student' ? route : undefined;
  const courseTools = mobile && (page==='detail' || page==='roster');
  const agenda = page==='courses' && user.active?.role==='teacher' ? route : undefined;
  const courseTitle = course ? user.active?.role==='teacher' ? course.groupName : course.name :
    catalog ? '我的课程' : undefined;
  const shortcut = studying && !start && !['lesson', 'detail', 'answer', 'compose'].includes(page) && !(mobile && page==='reviews' && route?.recipientId) &&
    <LiveShortcut auth={auth} go={returnToLesson} />;
  const profileShell = profile || (accountDetail && page!=='preferences');
  return <div className={'account-layout'+(mobile?' fusion-mobile':'')+(profileShell?' mobile-appearance mp-shell':'')}
    data-theme={profileShell?appearance.theme:undefined}
    data-account={profile?'mine':accountDetail?page:undefined}
    data-teacher={mobile && user.active?.role==='teacher'} data-home={start} data-dock={dock || researchDock || bell}>
    {user.active && <PreferenceEffects {...{auth,user}} />}
    <aside>
      <Brand />
      <nav aria-label="账号导航">
        {menu.map(([target, title, Icon]) => <button key={target} type="button"
          aria-current={activeMenu === target ? 'page' : undefined}
          disabled={auth.busy} onClick={() => move(target)}>
          <Icon size={19} />{title}{target === 'messages' && badge}
        </button>)}
      </nav>
      {logoutButton}
    </aside>
    <div className={profileShell?'account-body mobile-viewport mp-viewport':'account-body'}>
      {auth.disconnected && <div role="status" className="recovery-line">
        <CloudOff size={17}/><span>连接中断 · 内容可能未更新</span>
        <button type="button" disabled={auth.busy} onClick={()=>auth.refresh()}>重新连接</button>
      </div>}
      {(home || dock && page!=='messages') && studying && <MailAlerts auth={auth} change={setAlerts} />}
      {mobile ? profile ? <button type="button" hidden aria-label="返回首页" data-trial-back={trialVersion && 'page'}
        onClick={back} disabled={auth.busy}/> : !start && !bell && !studentLearning && !teacherLearning && page!=='lesson' && page!=='material' && page!=='upload' && page!=='reviews' &&
        (page!=='messages' || route?.messageTab==='remind') &&
        (page!=='materials' || route?.library==='tool') &&
        !(user.active?.role==='student' && (page==='papers' || page==='answer')) &&
        !(user.active?.role==='teacher' && (page==='compose' || page==='issued')) && <MobilePageBar title={title} onBack={back} disabled={auth.busy}
        heading={courseTitle}
        subtitle={course && user.active?.role==='student' ? course.groupName+' · '+course.memberCount+' 人' : undefined}
        actions={page==='roster' ? <span id="roster-export"/> : agenda ?
          <button type="button" className="mc-all-reviews" onClick={()=>go({page:'reviews'})} disabled={auth.busy}>全部批阅</button> :
          catalog && <button type="button" aria-label={page==='courses'?'每周课表':'学期书架'} disabled={auth.busy}
          onClick={()=>go({...route,page:page==='courses'?'schedule':'courses',offset:0},true)}>
          {page==='courses'?<CalendarDays size={20}/>:<LayoutGrid size={20}/>}
        </button>}
        onAppearance={studentCatalog || agenda || courseTools || accountDetail ? undefined : toggleAppearance} /> : <header className="page-title">
        {!home && <button type="button" aria-label="返回" data-trial-back={trialVersion && 'page'} disabled={auth.busy} onClick={back}>
          <ChevronLeft size={22} />
        </button>}
        <h1>{title}</h1>
        <ThemeButton appearance={appearance} />
      </header>}
      <div className="acc-root" key={page} ref={content} onSubmitCapture={event => {
        // A personal course invitation can switch the active workspace.
        if (page === 'enroll' && !confirmChange('确认选课？如果加入课程后切换身份，')) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
        <Drafts.Provider value={drafts}>
          <Suspense fallback={<div className="edu-quiet" role="status">正在加载…</div>}>{view()}</Suspense>
        </Drafts.Provider>
        {courseTools && <button className="mc-appearance" type="button" disabled={auth.busy}
          onClick={toggleAppearance}><SwatchBook size={17}/>切换外观</button>}
      </div>
      {!dock && !researchDock && !bell && shortcut}
      {mobile && sheet && <MobilePicker {...{auth,appearance,choice,choose,go}} initial={sheet} catalog={studentCatalog || agenda} agenda={!!agenda}
        close={()=>setSheet(undefined)}/>}
    </div>
    {(dock || researchDock || bell) && shortcut}
    {(dock || researchDock || bell) && <MobileTabBar active={bell?'assistant':researchDock?'home':tab} onSelect={selectTab} unread={alerts} disabled={auth.busy} />}
  </div>;
}
