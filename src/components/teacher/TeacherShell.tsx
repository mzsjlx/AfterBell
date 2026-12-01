import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckSquare,
  ChevronDown,
  FileText,
  FolderOpen,
  Globe,
  Home,
  LineChart,
  MessagesSquare,
  Monitor,
  Search,
  Settings2,
  Smartphone,
  Users,
} from 'lucide-react';
import { ClassGroup, TeacherNavKey, TeacherRoleMode } from '../../types';
import { AfterBellLockup } from '../ui/AfterBellBrand';
import { Image3SparkleIcon } from '../ui/IconTiles';
import { InlineThemeSwitcher, WarmTooltip } from '../ui/Primitives';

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

const TEACHER_NAV_ITEMS: {
  key: TeacherNavKey;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}[] = [
  { key: 'workbench', label: '教研概览', icon: Home },
  { key: 'ai_assistant', label: '智能助教', icon: Image3SparkleIcon },
  { key: 'classes', label: '班级管理', icon: Users },
  { key: 'analytics', label: '学情洞察', icon: LineChart },
  { key: 'resources', label: '资料库', icon: FolderOpen },
  { key: 'plaza', label: '教研广场', icon: MessagesSquare },
  { key: 'grading', label: '作业初审', icon: CheckSquare },
];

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
  courseTitle,
  children,
}) => {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const [majorMenuOpen, setMajorMenuOpen] = useState(false);
  const avatarRef = useRef<HTMLDivElement>(null);
  const classMenuRef = useRef<HTMLDivElement>(null);
  const majorMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (avatarRef.current && !avatarRef.current.contains(e.target as Node)) setAvatarOpen(false);
      if (classMenuRef.current && !classMenuRef.current.contains(e.target as Node)) setClassMenuOpen(false);
      if (majorMenuRef.current && !majorMenuRef.current.contains(e.target as Node)) setMajorMenuOpen(false);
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

  if (viewportWidth < 1024) {
    return (
      <div className="min-h-dvh w-full flex items-center justify-center p-6">
        <div className="surface-card max-w-[360px] w-full p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-[20px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <Smartphone size={24} strokeWidth={1.65} />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--brand-ink)]">检测到窄屏设备</h1>
            <p className="text-[13px] text-[var(--text-secondary)] mt-1.5">
              切换至铃后轻量化教师手机端，体验更舒展顺手。
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchToTeacherPhone}
            className="w-full h-11 rounded-full specular-btn-primary text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Smartphone size={15} />
            <span>进入教师手机端</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full p-3.5 md:p-4 flex justify-center overflow-hidden">
      {/* Melodify Translucent Frosted-Glass Desktop Shell (Image 1 Proportions!) */}
      <div className="liquid-shell w-full max-w-[1440px] h-full flex overflow-hidden">
        {/* Left Translucent Glass Sidebar (Exact Image 1 Hierarchy + Bottom Full-Bleed Gradient Promo Card!) */}
        <aside
          style={{ background: 'var(--l0-rail)' }}
          className="w-[228px] shrink-0 border-r border-white/70 flex flex-col h-full backdrop-blur-2xl"
        >
          {/* Brand Header */}
          <div className="h-[72px] px-5 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToLanding}
              title="返回铃后产品官网"
              className="text-left cursor-pointer hover:opacity-85 transition-opacity min-w-0"
            >
              <AfterBellLockup size="sm" subtitle={courseTitle} />
            </button>
          </div>

          {/* Role Toggle */}
          <div className="px-4 pb-3 space-y-2">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full segmented-track text-[11.5px]">
              <button
                type="button"
                onClick={() => onChangeRoleMode('course_lead')}
                className={`h-7 rounded-full transition-all cursor-pointer ${
                  roleMode === 'course_lead'
                    ? 'segmented-thumb text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                负责人
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeRoleMode('instructor');
                  const first = classes.find((c) => c.major === selectedMajor);
                  if (first) onSelectClassId(first.id);
                }}
                className={`h-7 rounded-full transition-all cursor-pointer ${
                  roleMode === 'instructor'
                    ? 'segmented-thumb text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                任课师
              </button>
            </div>

            {roleMode === 'instructor' && (
              <div className="relative" ref={majorMenuRef}>
                <button
                  type="button"
                  onClick={() => setMajorMenuOpen((v) => !v)}
                  className="w-full h-8 px-3 rounded-full bg-white/75 border border-white/90 text-[12px] text-[var(--text-primary)] flex items-center justify-between shadow-2xs cursor-pointer"
                >
                  <span className="truncate">{selectedMajor}</span>
                  <ChevronDown size={12} className={`text-[var(--text-muted)] transition-transform ${majorMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {majorMenuOpen && (
                  <div className="absolute left-0 right-0 mt-1.5 surface-elevated p-1.5 z-50 space-y-0.5">
                    {majors.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          onChangeMajor(m);
                          const first = classes.find((c) => c.major === m);
                          if (first) onSelectClassId(first.id);
                          setMajorMenuOpen(false);
                        }}
                        className={`w-full h-8 px-2.5 rounded-[11px] text-left text-[12px] cursor-pointer ${
                          selectedMajor === m
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'hover:bg-[var(--neutral-soft)] text-[var(--text-primary)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Nav List (7 items, <=4 chars) */}
          <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="教师端主菜单">
            {TEACHER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectNav(item.key)}
                  className={`relative w-full h-10 px-3.5 rounded-[14px] flex items-center justify-between transition-all cursor-pointer ${
                    active
                      ? 'bg-white/90 text-[var(--accent)] font-semibold shadow-[0_8px_20px_-12px_rgba(108,92,231,0.34)] border border-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--brand-ink)] hover:bg-white/55 border border-transparent'
                  }`}
                >
                  {active && <span className="absolute left-1.5 top-2.5 bottom-2.5 w-[3px] rounded-full brand-gradient-bar" />}
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon size={16} strokeWidth={active ? 2 : 1.65} />
                    <span className="text-[13px] truncate">{item.label}</span>
                  </span>
                  {item.key === 'grading' && pendingGradingCount > 0 && (
                    <span className="font-mono-num text-[10.5px] px-1.5 h-5 rounded-full specular-btn-primary flex items-center justify-center">
                      {pendingGradingCount}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Image 1 Secondary Utility Group (Subtle Divider + System Controls) */}
            <div className="pt-3 mt-3 border-t border-[var(--border)] space-y-1">
              <button
                type="button"
                onClick={onExportReport}
                className="w-full h-9 px-3.5 rounded-[12px] flex items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--brand-ink)] hover:bg-white/55 transition-colors cursor-pointer"
              >
                <FileText size={15} strokeWidth={1.6} />
                <span>学情报告</span>
              </button>
              <button
                type="button"
                onClick={onOpenOps}
                className="w-full h-9 px-3.5 rounded-[12px] flex items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--brand-ink)] hover:bg-white/55 transition-colors cursor-pointer"
              >
                <Settings2 size={15} strokeWidth={1.6} />
                <span>运营与模型</span>
              </button>
              <button
                type="button"
                onClick={onBackToLanding}
                className="w-full h-9 px-3.5 rounded-[12px] flex items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-white/55 transition-colors cursor-pointer"
              >
                <Globe size={15} strokeWidth={1.6} />
                <span>返回产品官网</span>
              </button>
            </div>
          </nav>

          {/* Image 1 Signature Bottom Full-Bleed Purple->Peach Gradient Promo Card */}
          <div className="p-3.5">
            <div className="afterbell-promo-card p-4 text-white space-y-2.5">
              <div className="text-[13.5px] font-bold leading-snug">铃后 · 教研巡检计划</div>
              <div className="text-[11px] text-white/85 leading-relaxed">
                07:00 AI 静默巡检已完成，点击即刻对话出题与分析
              </div>
              <button
                type="button"
                onClick={() => onSelectNav('ai_assistant')}
                className="h-8 px-4 rounded-full bg-white text-[var(--brand-ink)] text-[11.5px] font-semibold shadow-sm hover:scale-[1.02] transition-transform cursor-pointer"
              >
                立即体验
              </button>
            </div>
          </div>
        </aside>

        {/* Right Frosted Main Column */}
        <div className="flex-1 min-w-0 flex flex-col bg-transparent">
          {/* Frosted Glass Top Header (Explicit relative z-30, whitespace-nowrap prevents pill wrapping!) */}
          <header className="relative z-30 h-[66px] shrink-0 px-5 xl:px-6 flex items-center justify-between gap-2.5 border-b border-white/65 surface-glass">
            {/* Left: Class Switcher + Global ⌘K Search */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative shrink-0" ref={classMenuRef}>
                <button
                  type="button"
                  aria-label="全局班级切换"
                  aria-expanded={classMenuOpen}
                  onClick={() => setClassMenuOpen((v) => !v)}
                  className="h-9 pl-3.5 pr-3 rounded-full specular-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <span>{selectedClassLabel}</span>
                  <ChevronDown
                    size={13}
                    className={`text-[var(--text-muted)] transition-transform ${classMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {classMenuOpen && (
                  <div className="absolute left-0 mt-2 w-[206px] surface-elevated view-enter p-1.5 z-50 space-y-0.5">
                    {roleMode === 'course_lead' && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectClassId('all');
                          setClassMenuOpen(false);
                        }}
                        className={`w-full h-9 px-3 rounded-[12px] text-left text-[12.5px] flex items-center justify-between cursor-pointer ${
                          selectedClassId === 'all'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'hover:bg-[var(--neutral-soft)] text-[var(--text-primary)]'
                        }`}
                      >
                        <span>全部班级（{classes.length}）</span>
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
                        className={`w-full h-9 px-3 rounded-[12px] text-left text-[12.5px] flex items-center justify-between cursor-pointer ${
                          selectedClassId === cls.id
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'hover:bg-[var(--neutral-soft)] text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="truncate">{cls.name}</span>
                        <span className="font-mono-num text-[11px] opacity-70">{cls.studentCount}人</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onOpenSearch}
                className="surface-recessed h-9 w-[176px] xl:w-[236px] px-3.5 rounded-full flex items-center justify-between text-[12.5px] text-[var(--text-muted)] hover:bg-white/85 cursor-pointer transition-colors min-w-0"
              >
                <span className="flex items-center gap-2 truncate">
                  <Search size={14} strokeWidth={1.65} />
                  <span>搜索学生、资料或功能…</span>
                </span>
                <kbd className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-full bg-white/90 text-[var(--text-secondary)]">
                  ⌘K
                </kbd>
              </button>
            </div>

            {/* Right: Palette + Role + Device + Bell + Avatar (All whitespace-nowrap shrink-0) */}
            <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
              <InlineThemeSwitcher />

              <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px] shrink-0">
                <span className="h-7 px-2.5 rounded-full segmented-thumb text-[var(--brand-ink)] font-semibold inline-flex items-center whitespace-nowrap">
                  教师端
                </span>
                <button
                  type="button"
                  onClick={onSwitchToStudentWeb}
                  className="h-7 px-2.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer transition-colors"
                >
                  学生端
                </button>
              </div>

              <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px] shrink-0">
                <span className="h-7 px-2.5 rounded-full specular-btn-primary font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                  <Monitor size={13} />
                  <span>网页端</span>
                </span>
                <button
                  type="button"
                  onClick={onSwitchToTeacherPhone}
                  className="h-7 px-2.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Smartphone size={13} />
                  <span>手机端</span>
                </button>
              </div>

              <WarmTooltip label="消息中心" side="bottom">
                <button
                  type="button"
                  onClick={onOpenMessages}
                  aria-label="打开消息中心"
                  className="relative h-9 w-9 rounded-full specular-btn-secondary flex items-center justify-center text-[var(--brand-ink)] shrink-0 cursor-pointer"
                >
                  <Bell size={15} strokeWidth={1.7} />
                  {unreadMessageCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--danger)] text-white font-mono-num text-[10px] font-medium flex items-center justify-center ring-2 ring-white">
                      {unreadMessageCount}
                    </span>
                  )}
                </button>
              </WarmTooltip>

              <div className="relative shrink-0" ref={avatarRef}>
                <button
                  type="button"
                  onClick={() => setAvatarOpen((v) => !v)}
                  className="h-9 pl-1.5 pr-3 rounded-full specular-btn-secondary flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full specular-btn-primary text-[11px] font-semibold flex items-center justify-center">
                    {teacherName.slice(0, 1)}
                  </span>
                  <span className="text-[12.5px] font-medium text-[var(--brand-ink)]">{teacherName}</span>
                </button>

                {avatarOpen && (
                  <div className="absolute right-0 mt-2 w-[188px] surface-elevated view-enter p-1.5 z-50">
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarOpen(false);
                        onExportReport();
                      }}
                      className="w-full h-9 px-3 rounded-[12px] flex items-center gap-2 text-[12.5px] hover:bg-[var(--neutral-soft)] cursor-pointer"
                    >
                      <FileText size={14} className="text-[var(--accent)]" />
                      <span>导出学情报告</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarOpen(false);
                        onOpenOps();
                      }}
                      className="w-full h-9 px-3 rounded-[12px] flex items-center gap-2 text-[12.5px] hover:bg-[var(--neutral-soft)] cursor-pointer"
                    >
                      <Settings2 size={14} className="text-[var(--text-secondary)]" />
                      <span>运营与模型配置</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarOpen(false);
                        onBackToLanding();
                      }}
                      className="w-full h-9 px-3 rounded-[12px] flex items-center gap-2 text-[12.5px] hover:bg-[var(--neutral-soft)] cursor-pointer"
                    >
                      <Globe size={14} className="text-[var(--accent)]" />
                      <span>返回产品官网</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 px-6 py-5 overflow-y-auto view-enter" key={activeNav}>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
};
