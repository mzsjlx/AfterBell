import { BunnyIcon } from '../assistant/Bunny';
import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Globe,
  Home,
  MessagesSquare,
  Monitor,
  Search,
  Settings,
  Settings2,
  Smartphone,
  X,
} from 'lucide-react';
import { ClassGroup, TeacherNavKey, TeacherRoleMode } from '../../types';
import {
  PlazaLayersIcon,
  TEACHER_ASSET_BASE,
  TeacherBrandSymbol,
} from './TeacherEditorialAssets';

interface TeacherShellProps {
  activeNav: TeacherNavKey;
  onSelectNav: (nav: TeacherNavKey) => void;
  classes: ClassGroup[];
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  roleMode: TeacherRoleMode;
  onChangeRoleMode: (role: TeacherRoleMode) => void;
  selectedMajor: string;
  onChangeMajor: (major: string) => void;
  unreadMessageCount: number;
  pendingGradingCount: number;
  onOpenSearch: () => void;
  onOpenMessages: () => void;
  onSwitchToStudentWeb: () => void;
  onSwitchToTeacherPhone: () => void;
  onBackToLanding: () => void;
  onOpenOps: () => void;
  onExportReport: () => void;
  teacherName: string;
  courseTitle: string;
  children: React.ReactNode;
}

const SUBVIEW_META: Record<TeacherNavKey, { title: string; subtitle: string }> = {
  workbench: { title: '教学管理', subtitle: '电路原理 · 课堂活动与实时教学空间' },
  analytics: { title: '工作台 · 学情洞察', subtitle: '知识点掌握曲线、作业趋势与高风险预警' },
  classes: { title: '班级与学生', subtitle: '平行班名册、进度对比与一对一跟进' },
  ai_assistant: { title: '问铃后', subtitle: '智能备课、微测命题、学情追问与教研助手' },
  resources: { title: '我的资源', subtitle: '课程讲义、习题集与 AI 知识库挂载管理' },
  plaza: { title: '教研广场', subtitle: '同行教研案例、同问聚焦与精品题库共享' },
  grading: { title: '作业批阅中心', subtitle: 'AI 预审异常置顶、逐项 Rubric 评分与复核' },
  messages: { title: '消息中心', subtitle: '班级会话、教学事务通知与教研通讯录' },
};

export const TeacherShell: React.FC<TeacherShellProps> = ({
  activeNav,
  onSelectNav,
  classes,
  selectedClassId,
  onSelectClassId,
  roleMode,
  onChangeRoleMode,
  selectedMajor,
  onChangeMajor,
  unreadMessageCount,
  pendingGradingCount,
  onOpenSearch,
  onOpenMessages,
  onSwitchToStudentWeb,
  onSwitchToTeacherPhone,
  onBackToLanding,
  onOpenOps,
  onExportReport,
  teacherName,
  children,
}) => {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const classMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileMenuOpen(false);
      if (classMenuRef.current && !classMenuRef.current.contains(e.target as Node)) setClassMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const majors = Array.from(new Set(classes.map((c) => c.major)));
  const visibleClasses = roleMode === 'course_lead' ? classes : classes.filter((c) => c.major === selectedMajor);
  const selectedClassLabel =
    selectedClassId === 'all'
      ? `全部班级（${classes.length}）`
      : classes.find((c) => c.id === selectedClassId)?.name || `全部班级（${classes.length}）`;

  if (viewportWidth < 960) {
    return (
      <div className="min-h-dvh w-full teacher-editorial-shell flex items-center justify-center p-6">
        <div className="surface-card max-w-[360px] w-full p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-[18px] bg-[#EFEDFB] text-[#5B4EE0] flex items-center justify-center mx-auto">
            <Smartphone size={24} strokeWidth={1.65} />
          </div>
          <div>
            <h1 className="teacher-editorial-serif text-[19px] font-semibold text-[#1A1D32]">检测到窄屏设备</h1>
            <p className="text-[13px] text-[#66697E] mt-1.5">切换至铃后轻量化教师手机端，体验更舒展顺手。</p>
          </div>
          <button
            type="button"
            onClick={onSwitchToTeacherPhone}
            className="w-full h-11 rounded-full bg-[#5B4EE0] hover:bg-[#4F42D0] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Smartphone size={15} />
            <span>进入教师手机端</span>
          </button>
        </div>
      </div>
    );
  }

  const workspaceItems: {
    key: string;
    label: string;
    active: boolean;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    onClick: () => void;
    badge?: number;
  }[] = [
    {
      key: 'workbench',
      label: '工作台',
      active: activeNav === 'workbench',
      icon: Home,
      onClick: () => onSelectNav('workbench'),
    },
    {
      key: 'classes',
      label: '教学管理',
      active: activeNav === 'classes' || activeNav === 'analytics' || activeNav === 'grading',
      icon: BookOpen,
      onClick: () => onSelectNav('classes'),
    },
    {
      key: 'ai_assistant',
      label: 'AI 助教',
      active: activeNav === 'ai_assistant',
      icon: BunnyIcon,
      onClick: () => onSelectNav('ai_assistant'),
    },
    {
      key: 'plaza',
      label: '教研广场',
      active: activeNav === 'plaza',
      icon: PlazaLayersIcon,
      onClick: () => onSelectNav('plaza'),
    },
    {
      key: 'messages',
      label: '消息中心',
      active: activeNav === 'messages',
      icon: Bell,
      onClick: () => onSelectNav('messages'),
      badge: unreadMessageCount,
    },
  ];

  // Full-bleed editorial canvas on Workbench, 6-Tab Class Hub, 4-Tab Plaza, Message Center, AND Resources!
  const isFullBleedView =
    activeNav === 'workbench' ||
    activeNav === 'classes' ||
    activeNav === 'analytics' ||
    activeNav === 'plaza' ||
    activeNav === 'messages' ||
    activeNav === 'resources';

  return (
    <div className="h-dvh w-full teacher-editorial-shell flex overflow-hidden">
      {/* ================================================================= */}
      {/* LEFT WARM-IVORY EDITORIAL SIDEBAR (EXACT REFERENCE ARCHITECTURE)  */}
      {/* ================================================================= */}
      <aside className="teacher-editorial-sidebar w-[198px] xl:w-[214px] shrink-0 flex flex-col h-full select-none">
        {/* Top Brand Lockup: 铃后 / 教师工作空间 */}
        <div className="px-5 pt-6 pb-5 border-b border-[#EFECEB]">
          <button
            type="button"
            onClick={onBackToLanding}
            title="返回铃后产品官网"
            className="text-left group cursor-pointer block"
          >
            <div className="flex items-center gap-2.5">
              <TeacherBrandSymbol className="w-[48px] h-[40px] group-hover:scale-[1.03] transition-transform" />
              <span className="text-[24px] font-bold tracking-[0.04em] text-[#1C1F3A] leading-none">铃后</span>
            </div>
            <div className="mt-2.5 pl-[16px] text-[14.5px] font-normal text-[#54576D] tracking-[0.04em]">
              教师工作空间
            </div>
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto no-scrollbar py-5" aria-label="教师端主菜单">
          {/* Group 1: 工作空间 */}
          <div className="px-5 mb-3 text-[13.5px] font-medium text-[#6C6F84] tracking-[0.02em]">工作空间</div>
          <div className="space-y-1.5 px-2.5">
            {workspaceItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className={`relative w-full h-[44px] px-3.5 rounded-[10px] flex items-center justify-between text-left transition-all cursor-pointer ${
                    item.active
                      ? 'teacher-nav-active'
                      : 'text-[#2D3045] hover:bg-[#F3F0F8]/70 hover:text-[#181B32]'
                  }`}
                >
                  {/* Signature Left Violet Indicator Bar on Active Item */}
                  {item.active && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-2.5 top-[5px] bottom-[5px] w-[4px] rounded-r-full bg-[#6659E6]"
                    />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon size={19.5} strokeWidth={item.active ? 1.85 : 1.55} />
                    <span className="text-[15.5px] truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 && !isFullBleedView ? (
                    <span className="w-2 h-2 rounded-full bg-[#6659E6] shrink-0" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Crisp Hairline Divider */}
          <div className="mx-5 my-5 border-t border-[#EFECEB]" />

          {/* Group 2: 个人空间 */}
          <div className="px-5 mb-3 text-[13.5px] font-medium text-[#6C6F84] tracking-[0.02em]">个人空间</div>
          <div className="space-y-1.5 px-2.5">
            <button
              type="button"
              onClick={() => onSelectNav('resources')}
              className={`relative w-full h-[44px] px-3.5 rounded-[10px] flex items-center gap-3 text-left transition-all cursor-pointer ${
                activeNav === 'resources'
                  ? 'teacher-nav-active'
                  : 'text-[#2D3045] hover:bg-[#F3F0F8]/70 hover:text-[#181B32]'
              }`}
            >
              {activeNav === 'resources' && (
                <span
                  aria-hidden="true"
                  className="absolute -left-2.5 top-[5px] bottom-[5px] w-[4px] rounded-r-full bg-[#6659E6]"
                />
              )}
              <Folder size={19.5} strokeWidth={activeNav === 'resources' ? 1.85 : 1.55} />
              <span className="text-[15.5px]">我的资源</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="relative w-full h-[44px] px-3.5 rounded-[10px] flex items-center gap-3 text-left text-[#2D3045] hover:bg-[#F3F0F8]/70 hover:text-[#181B32] transition-all cursor-pointer"
            >
              <Settings size={19.5} strokeWidth={1.55} />
              <span className="text-[15.5px]">设置</span>
            </button>
          </div>
        </nav>

        {/* Bottom Teacher Account Footer (周明远 / 教师账号) */}
        <div className="relative px-4.5 py-4.5 border-t border-[#EFECEB]" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="w-full p-1.5 -m-1.5 rounded-[12px] flex items-center gap-3 hover:bg-[#F3F0F8]/80 transition-colors text-left cursor-pointer"
          >
            <img
              src={`${TEACHER_ASSET_BASE}/avatar-zhou.png`}
              alt={teacherName}
              className="w-[42px] h-[42px] rounded-full object-cover ring-1 ring-[#E9E5E3] shrink-0 select-none"
              draggable={false}
            />
            <div className="min-w-0 leading-tight">
              <div className="text-[15.5px] font-semibold text-[#1C1E33] truncate">{teacherName}</div>
              <div className="text-[12.5px] text-[#84879A] mt-1">教师账号</div>
            </div>
          </button>

          {/* Refined Quick-Action Popover (All Platform Features Accessible with Zero Top-Bar Clutter) */}
          {profileMenuOpen && (
            <div className="absolute left-3 right-3 bottom-[74px] surface-elevated view-enter p-1.5 z-50 space-y-0.5 text-[12.5px]">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSelectNav('grading');
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center justify-between text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <CheckSquare size={14} className="text-[#5E52E0]" />
                  <span>作业初审</span>
                </span>
                {pendingGradingCount > 0 && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[#FDECD8] text-[#B77130] font-medium">
                    {pendingGradingCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSelectNav('plaza');
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <MessagesSquare size={14} className="text-[#5E52E0]" />
                <span>教研广场</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenSearch();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center justify-between text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Search size={14} className="text-[#6E7187]" />
                  <span>全局搜索</span>
                </span>
                <kbd className="text-[10px] text-[#8C8FA3] font-mono-num">⌘K</kbd>
              </button>
              <div className="my-1 border-t border-[#EFEDF5]" />
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSwitchToStudentWeb();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <Monitor size={14} className="text-[#5E52E0]" />
                <span>切换学生端</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSwitchToTeacherPhone();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <Smartphone size={14} className="text-[#6E7187]" />
                <span>教师手机端</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onExportReport();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <FileText size={14} className="text-[#6E7187]" />
                <span>导出学情报告</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenOps();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#262940] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <Settings2 size={14} className="text-[#6E7187]" />
                <span>运营与模型配置</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onBackToLanding();
                }}
                className="w-full h-9 px-3 rounded-[10px] flex items-center gap-2 text-[#5E52E0] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <Globe size={14} />
                <span>返回产品官网</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT MAIN EDITORIAL WORKSPACE CANVAS                             */}
      {/* ================================================================= */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Whisper-quiet sub-view top header ONLY on secondary tabs; Primary Cockpit & 6-Tab Class Hub stay 100% pure & full-bleed! */}
        {!isFullBleedView && (
          <header className="h-[58px] shrink-0 px-8 border-b border-[#EFECEB] bg-[#FBF9FC]/90 flex items-center justify-between gap-4 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onSelectNav('workbench')}
                className="text-[12.5px] text-[#7D8095] hover:text-[#5E52E0] transition-colors cursor-pointer shrink-0"
              >
                教学管理
              </button>
              <ChevronRight size={13} className="text-[#C2C0CE] shrink-0" />
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="teacher-editorial-serif text-[17px] font-semibold text-[#1A1D32] truncate">
                  {SUBVIEW_META[activeNav].title}
                </h1>
                <span className="hidden xl:inline text-[12px] text-[#83869A] truncate">
                  {SUBVIEW_META[activeNav].subtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Sub-view class switcher */}
              <div className="relative" ref={classMenuRef}>
                  <button
                    type="button"
                    onClick={() => setClassMenuOpen((v) => !v)}
                    className="h-8.5 px-3 rounded-[9px] border border-[#E6E4EE] bg-white text-[12.5px] text-[#282B40] inline-flex items-center gap-1.5 hover:border-[#D0CCE2] cursor-pointer transition-colors"
                  >
                    <span>{selectedClassLabel}</span>
                    <ChevronDown size={13} className="text-[#82859A]" />
                  </button>
                  {classMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-[200px] surface-elevated p-1.5 z-50 space-y-0.5">
                      {roleMode === 'course_lead' && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectClassId('all');
                            setClassMenuOpen(false);
                          }}
                          className={`w-full h-8.5 px-3 rounded-[9px] text-left text-[12.5px] cursor-pointer ${
                            selectedClassId === 'all'
                              ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold'
                              : 'hover:bg-[#F6F5FA] text-[#262940]'
                          }`}
                        >
                          全部班级（{classes.length}）
                        </button>
                      )}
                      {visibleClasses.map((cls) => (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => {
                            onSelectClassId(cls.id);
                            setClassMenuOpen(false);
                          }}
                          className={`w-full h-8.5 px-3 rounded-[9px] text-left text-[12.5px] flex items-center justify-between cursor-pointer ${
                            selectedClassId === cls.id
                              ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold'
                              : 'hover:bg-[#F6F5FA] text-[#262940]'
                          }`}
                        >
                          <span className="truncate">{cls.name}</span>
                          <span className="text-[11px] opacity-65 tabular-nums">{cls.studentCount}人</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

              <button
                type="button"
                onClick={onOpenSearch}
                className="h-8.5 px-3 rounded-[9px] border border-[#E6E4EE] bg-white hover:border-[#D0CCE2] text-[12px] text-[#7D8095] inline-flex items-center gap-2 cursor-pointer"
              >
                <Search size={13} />
                <span>搜索</span>
                <kbd className="text-[10px] font-mono-num text-[#9A9CB0]">⌘K</kbd>
              </button>
            </div>
          </header>
        )}

        {/* Main Scrollable Viewport */}
        <main
          className={`flex-1 overflow-y-auto no-scrollbar view-enter ${
            isFullBleedView ? '' : 'px-8 py-6'
          }`}
          key={activeNav}
        >
          {children}
        </main>
      </div>

      {/* ================================================================= */}
      {/* EDITORIAL TEACHER SETTINGS & WORKSPACE SWITCH MODAL               */}
      {/* ================================================================= */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1B1D32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[460px] p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h2 className="teacher-editorial-serif text-[18px] font-semibold text-[#1A1D32]">工作空间设置</h2>
                <p className="text-[12px] text-[#7B7E92] mt-0.5">视角切换、端侧预览与教务报告工具</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Teaching Role Perspective */}
            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[#75788C]">教研角色权限</div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-[12px] bg-[#F4F2F8]">
                <button
                  type="button"
                  onClick={() => onChangeRoleMode('course_lead')}
                  className={`h-9 rounded-[9px] text-[13px] cursor-pointer transition-all ${
                    roleMode === 'course_lead'
                      ? 'bg-white text-[#5B4EE0] font-semibold shadow-xs'
                      : 'text-[#686B80] hover:text-[#1D2036]'
                  }`}
                >
                  课程负责人（全专业）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeRoleMode('instructor');
                    const first = classes.find((c) => c.major === selectedMajor);
                    if (first) onSelectClassId(first.id);
                  }}
                  className={`h-9 rounded-[9px] text-[13px] cursor-pointer transition-all ${
                    roleMode === 'instructor'
                      ? 'bg-white text-[#5B4EE0] font-semibold shadow-xs'
                      : 'text-[#686B80] hover:text-[#1D2036]'
                  }`}
                >
                  任课教师（分专业）
                </button>
              </div>
              {roleMode === 'instructor' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {majors.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onChangeMajor(m);
                        const first = classes.find((c) => c.major === m);
                        if (first) onSelectClassId(first.id);
                      }}
                      className={`h-7.5 px-3 rounded-full text-[12px] cursor-pointer ${
                        selectedMajor === m
                          ? 'bg-[#EFEDFB] text-[#5B4EE0] font-medium'
                          : 'bg-[#F4F3F8] text-[#66697E]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Workspace & Role Switches */}
            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[#75788C]">快捷视图与端侧切换</div>
              <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onSwitchToStudentWeb();
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <Monitor size={15} className="text-[#5E52E0]" />
                  <span>预览学生端</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onSwitchToTeacherPhone();
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <Smartphone size={15} className="text-[#5E52E0]" />
                  <span>教师手机端</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onSelectNav('plaza');
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <MessagesSquare size={15} className="text-[#5E52E0]" />
                  <span>教研广场</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onSelectNav('grading');
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <CheckSquare size={15} className="text-[#5E52E0]" />
                  <span>作业批阅中心</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onExportReport();
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <FileText size={15} className="text-[#6F7287]" />
                  <span>导出学情报告</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalOpen(false);
                    onOpenOps();
                  }}
                  className="h-11 px-3.5 rounded-[12px] border border-[#EBE9F3] bg-white hover:border-[#CBC5EE] flex items-center gap-2.5 text-[#22253A] cursor-pointer"
                >
                  <Settings2 size={15} className="text-[#6F7287]" />
                  <span>运营与模型配置</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-[#EFECEB] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setSettingsModalOpen(false);
                  onBackToLanding();
                }}
                className="text-[12.5px] text-[#5E52E0] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Globe size={13.5} />
                <span>返回铃后产品官网</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="h-8.5 px-4 rounded-full bg-[#1E2036] text-white text-[12.5px] font-medium cursor-pointer hover:bg-[#2C2F4C]"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
