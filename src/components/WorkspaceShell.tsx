import React, { useState } from 'react';
import {
  Bell,
  ChevronRight,
  GraduationCap,
  Layers,
  LayoutTemplate,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { TeacherRoleScope, UITheme } from '../types';

export interface NavItemDef {
  key: string;
  label: string;
  short: string;
  count?: number;
  icon: React.ReactNode;
}

interface WorkspaceShellProps {
  courseTitle: string;
  teacherName: string;
  navItems: NavItemDef[];
  activeTab: string;
  onChangeTab: (key: string) => void;
  uiTheme: UITheme;
  onSelectTheme: (theme: UITheme) => void;
  teacherRole: TeacherRoleScope;
  activeMajor: string;
  availableMajors: string[];
  onChangeRoleScope: (role: TeacherRoleScope, major?: string) => void;
  onOpenStudentSimulator: () => void;
  onResetDemo: () => void;
  flushMain?: boolean;
  children: React.ReactNode;
}

const THEME_OPTIONS: { key: UITheme; label: string; short: string; icon: React.ReactNode }[] = [
  { key: 'dark', label: '曜石深玻璃', short: '深玻璃', icon: <Moon className="w-3 h-3" /> },
  { key: 'light', label: '极简钛灰', short: '钛灰', icon: <Sun className="w-3 h-3" /> },
  { key: 'cloud', label: '云境顶栏', short: '云境', icon: <LayoutTemplate className="w-3 h-3" /> },
];

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  courseTitle,
  teacherName,
  navItems,
  activeTab,
  onChangeTab,
  uiTheme,
  onSelectTheme,
  teacherRole,
  activeMajor,
  availableMajors,
  onChangeRoleScope,
  onOpenStudentSimulator,
  onResetDemo,
  flushMain = false,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const isProfileActive = activeTab === 'profile';
  const unreadMessagesCount = navItems.find((n) => n.key === 'messages')?.count ?? 0;

  const renderThemePillSwitcher = () => (
    <div
      role="group"
      aria-label="切换界面风格"
      className="inline-flex items-center p-0.5 rounded-full glass-track gap-0.5"
    >
      {THEME_OPTIONS.map((opt) => {
        const active = uiTheme === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onSelectTheme(opt.key)}
            title={`切换至 ${opt.label}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] transition-colors cursor-pointer ${
              active
                ? uiTheme === 'cloud'
                  ? 'bg-[#181A20] text-white font-medium shadow-2xs'
                  : 'glacial-card text-[#141928] font-medium'
                : 'text-[#637085] hover:text-[#141928]'
            }`}
          >
            {opt.icon}
            <span className="hidden xl:inline">{opt.label}</span>
            <span className="xl:hidden hidden sm:inline">{opt.short}</span>
          </button>
        );
      })}
    </div>
  );

  // =========================================================================
  // LAYOUT MODE B: 云境顶栏 (Floating White Top Capsule Bar + Bento Canvas)
  // =========================================================================
  if (uiTheme === 'cloud') {
    return (
      <div className="relative w-full h-screen flex flex-col overflow-hidden">
        {/* Soft Periwinkle Cloud Mist Atmospheric Backdrop */}
        <div className="fixed inset-0 pointer-events-none ambient-field -z-10" aria-hidden="true" />

        {/* FLOATING TOP WHITE CAPSULE NAVBAR */}
        <div className="px-4 sm:px-6 pt-3.5 pb-2 shrink-0 no-print">
          <header className="cloud-topnav rounded-full px-3.5 sm:px-5 h-[58px] flex items-center justify-between gap-3">
            {/* Left: Brand Mark (Coral-Orange Geometric Accent Dot) */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="打开菜单"
                className="lg:hidden w-8 h-8 rounded-full bg-[#F3F6FC] flex items-center justify-center text-[#181B24] cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('overview')}
                className="flex items-center gap-2 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#FF8642] to-[#F97316] text-white flex items-center justify-center shadow-[0_4px_12px_-3px_rgba(249,115,22,0.55)]">
                  <Layers className="w-3.5 h-3.5 stroke-[2]" />
                </span>
                <span className="text-[16px] font-bold tracking-tight text-[#14171F]">{courseTitle}</span>
              </button>
            </div>

            {/* Center: Horizontal Capsule Navigation (Jet-Black Active Pill!) */}
            <nav aria-label="主导航" className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onChangeTab(item.key)}
                    className={`relative px-4 py-1.5 rounded-full text-[13.5px] transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#181A20] text-white font-medium shadow-[0_6px_16px_-6px_rgba(24,26,32,0.45)]'
                        : 'text-[#3C4252] hover:bg-[#F2F5FC] hover:text-[#14171F]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.count !== undefined && item.count > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10.5px] tabular leading-none ${
                          active ? 'bg-white/20 text-white' : 'bg-[#EEF3FF] text-[#1D5BFF] font-medium'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right: 3-Theme Switcher + Bell Circle + Reset + Avatar(我的) + Cobalt Blue CTA */}
            <div className="flex items-center gap-2 shrink-0">
              {renderThemePillSwitcher()}

              <button
                type="button"
                onClick={onResetDemo}
                title="重置演示数据"
                aria-label="重置演示数据"
                className="hidden sm:flex w-9 h-9 rounded-full bg-[#F4F6FB] hover:bg-[#EAEFF9] items-center justify-center text-[#3C4252] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 stroke-[1.8]" />
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('messages')}
                title="消息中心"
                aria-label="消息中心"
                className="relative w-9 h-9 rounded-full bg-[#181A20] text-white flex items-center justify-center hover:opacity-90 cursor-pointer"
              >
                <Bell className="w-4 h-4 stroke-[1.8]" />
                {unreadMessagesCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#EF4444] border-2 border-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('profile')}
                title={`我的（${teacherName}）`}
                aria-label="我的"
                className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-semibold cursor-pointer transition-all ${
                  isProfileActive
                    ? 'bg-[#1D5BFF] text-white ring-2 ring-[#1D5BFF]/30'
                    : 'bg-gradient-to-br from-[#2F3545] to-[#181A20] text-white'
                }`}
              >
                {teacherName.slice(0, 1)}
              </button>

              <button
                type="button"
                onClick={onOpenStudentSimulator}
                className="cloud-cta-blue inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden md:inline">模拟学生端</span>
              </button>
            </div>
          </header>
        </div>

        {/* MAIN FULL-WIDTH CLOUD CANVAS */}
        <main
          className={`flex-1 min-h-0 min-w-0 px-4 sm:px-6 pb-mobile-dock lg:pb-5 ${
            flushMain ? 'overflow-hidden pt-1 flex flex-col' : 'overflow-y-auto overscroll-contain pt-2'
          }`}
        >
          {flushMain ? (
            <div className="flex-1 min-h-0 glacial-card rounded-[24px] overflow-hidden">{children}</div>
          ) : (
            <div className="max-w-[1440px] mx-auto space-y-4">
              {/* Compact Inline Role / Major Scope Pill Strip (visible on non-overview tabs too) */}
              {activeTab !== 'overview' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[#647087]">教学视角：</span>
                    <div className="inline-flex p-0.5 rounded-full bg-white/85 border border-[#E6ECF7]">
                      <button
                        type="button"
                        onClick={() => onChangeRoleScope('course_lead', '全部专业')}
                        className={`px-3 py-1 rounded-full text-[11.5px] cursor-pointer ${
                          teacherRole === 'course_lead' ? 'bg-[#181A20] text-white font-medium' : 'text-[#5A657A]'
                        }`}
                      >
                        课程负责人 · 全专业
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeRoleScope(
                            'instructor',
                            activeMajor === '全部专业' ? availableMajors[0] || '电气工程' : activeMajor
                          )
                        }
                        className={`px-3 py-1 rounded-full text-[11.5px] cursor-pointer ${
                          teacherRole === 'instructor' ? 'bg-[#181A20] text-white font-medium' : 'text-[#5A657A]'
                        }`}
                      >
                        任课老师
                      </button>
                    </div>
                    {teacherRole === 'instructor' && (
                      <select
                        value={activeMajor}
                        onChange={(e) => onChangeRoleScope('instructor', e.target.value)}
                        className="rounded-full bg-white border border-[#E2E8F5] px-3 py-1 text-[11.5px] text-[#181B24] outline-none"
                      >
                        {availableMajors.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}
              {children}
            </div>
          )}
        </main>

        {/* MOBILE DRAWER & BOTTOM DOCK (Cloud mode) */}
        {mobileDrawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-[#14171F]/30 backdrop-blur-xs flex"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <div
              className="w-[270px] max-w-[82vw] h-full bg-white p-4 flex flex-col justify-between overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-bold text-[#14171F]">{courseTitle}</span>
                  <button
                    type="button"
                    aria-label="关闭菜单"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-1.5 rounded-full bg-[#F3F6FC] text-[#5A657A] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-1">
                  {navItems.map((item) => {
                    const active = activeTab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          onChangeTab(item.key);
                          setMobileDrawerOpen(false);
                        }}
                        className={`w-full px-3.5 py-2.5 rounded-full flex items-center justify-between text-[13px] cursor-pointer ${
                          active ? 'bg-[#181A20] text-white font-medium' : 'text-[#3C4252] hover:bg-[#F3F6FC]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        {item.count !== undefined && item.count > 0 && (
                          <span className="text-[11px] tabular">{item.count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onChangeTab('profile');
                  setMobileDrawerOpen(false);
                }}
                className="w-full px-3 py-2.5 rounded-full bg-[#F3F6FC] flex items-center gap-2.5 text-[13px] font-medium text-[#181B24] cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[#181A20] text-white flex items-center justify-center text-[12px]">
                  {teacherName.slice(0, 1)}
                </span>
                <span>我的 · {teacherName}</span>
              </button>
            </div>
          </div>
        )}

        <nav
          aria-label="教师端底部导航"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 no-print bg-white/95 border-t border-[#E6ECF7] px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
        >
          <div className="grid grid-cols-5 gap-1">
            {navItems.slice(0, 5).map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onChangeTab(item.key)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-[12px] cursor-pointer ${
                    active ? 'bg-[#181A20] text-white font-medium' : 'text-[#5A657A]'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span className="text-[10px] mt-0.5 leading-tight">{item.short}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  // =========================================================================
  // LAYOUT MODE A: 曜石深玻璃 / 极简钛灰 (Collapsible Left Sidebar Shell)
  // =========================================================================
  const renderNavList = (isCompact: boolean, onItemPicked?: () => void) => (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const active = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            title={isCompact ? item.label : undefined}
            onClick={() => {
              onChangeTab(item.key);
              onItemPicked?.();
            }}
            className={`relative w-full rounded-[13px] flex items-center transition-colors cursor-pointer ${
              isCompact ? 'justify-center h-10 px-0' : 'justify-between px-3 py-2.5 text-[13.5px]'
            } ${
              active
                ? 'glacial-card text-[#141928] font-medium'
                : 'text-[#4D596E] hover:bg-white/50 hover:text-[#141928]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className={active ? 'text-[#2F6ED4]' : 'text-[#637085]'}>{item.icon}</span>
              {!isCompact && <span className="truncate">{item.label}</span>}
            </span>

            {!isCompact && (
              <span className="flex items-center gap-1.5 shrink-0">
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-[6px] text-[11px] tabular leading-none ${
                      active
                        ? 'bg-[#5694F2]/15 text-[#2F6ED4] font-medium'
                        : 'bg-white/60 text-[#6B7689]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
                {active && <ChevronRight className="w-3.5 h-3.5 text-[#7A869A]" />}
              </span>
            )}

            {isCompact && item.count !== undefined && item.count > 0 && !active && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#8B93F6]" />
            )}
          </button>
        );
      })}
    </nav>
  );

  const renderRoleScopeCard = () => (
    <div className="mt-4 pt-3.5 border-t border-white/70 space-y-2.5">
      <div className="px-1 flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#7A869A] tracking-wide">教学视角</span>
        <span className="text-[11px] text-[#5B687D]">
          {teacherRole === 'course_lead' ? '全专业权限' : activeMajor}
        </span>
      </div>

      <div className="grid grid-cols-2 p-1 rounded-[11px] glass-track gap-1">
        <button
          type="button"
          onClick={() => onChangeRoleScope('course_lead', '全部专业')}
          className={`py-1.5 rounded-[8px] text-[11.5px] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            teacherRole === 'course_lead'
              ? 'glacial-card text-[#141928] font-medium'
              : 'text-[#637085] hover:text-[#141928]'
          }`}
        >
          <ShieldCheck className="w-3 h-3" />
          <span>课程负责人</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeRoleScope('instructor', activeMajor === '全部专业' ? availableMajors[0] || '电气工程' : activeMajor)
          }
          className={`py-1.5 rounded-[8px] text-[11.5px] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            teacherRole === 'instructor'
              ? 'glacial-card text-[#141928] font-medium'
              : 'text-[#637085] hover:text-[#141928]'
          }`}
        >
          <GraduationCap className="w-3 h-3" />
          <span>任课老师</span>
        </button>
      </div>

      {teacherRole === 'instructor' ? (
        <div className="glacial-card-subtle rounded-[13px] p-2.5 space-y-2">
          <div className="text-[11px] text-[#7A869A]">选择任教专业（自动匹配专属资料库）</div>
          <div className="flex flex-wrap gap-1.5">
            {availableMajors.map((major) => {
              const selected = activeMajor === major;
              return (
                <button
                  key={major}
                  type="button"
                  onClick={() => onChangeRoleScope('instructor', major)}
                  className={`px-2 py-1 rounded-[7px] text-[11px] transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#141928] text-white font-medium'
                      : 'bg-white/60 text-[#4D596E] hover:bg-white'
                  }`}
                >
                  {major}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="glacial-card-subtle rounded-[12px] px-3 py-2 text-[11.5px] text-[#637085] leading-relaxed">
          当前可查看全专业学情数据与全量资料库。
        </div>
      )}
    </div>
  );

  const renderBottomProfileButton = (isCompact: boolean, onPicked?: () => void) => (
    <div className="pt-2.5 mt-2 border-t border-white/75 shrink-0">
      <button
        type="button"
        title={isCompact ? '我的' : undefined}
        onClick={() => {
          onChangeTab('profile');
          onPicked?.();
        }}
        className={`w-full rounded-[14px] flex items-center transition-colors cursor-pointer ${
          isCompact ? 'justify-center p-1.5' : 'justify-between px-2.5 py-2'
        } ${
          isProfileActive
            ? 'glacial-card text-[#141928]'
            : 'hover:bg-white/55 text-[#2C3649]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[10px] bg-[#141928] text-white flex items-center justify-center text-[13px] font-semibold shrink-0">
            {teacherName.slice(0, 1)}
          </div>
          {!isCompact && (
            <div className="text-left min-w-0">
              <div className="text-[13px] font-semibold text-[#141928] truncate">我的</div>
              <div className="text-[11px] text-[#6E7C91] truncate">
                {teacherName} · {teacherRole === 'course_lead' ? '课程负责人' : activeMajor}
              </div>
            </div>
          )}
        </div>
        {!isCompact && <ChevronRight className="w-3.5 h-3.5 text-[#7A869A] shrink-0" />}
      </button>
    </div>
  );

  return (
    <div className="relative w-full h-screen flex overflow-hidden">
      <div className="fixed inset-0 pointer-events-none ambient-field -z-10" aria-hidden="true" />

      <div className="w-full h-full app-shell-full flex overflow-hidden">
        {/* UNIFIED COLLAPSIBLE SIDEBAR */}
        <aside
          className={`hidden lg:flex flex-col justify-between shrink-0 unified-sidebar transition-[width] duration-200 ease-out overflow-hidden no-print ${
            collapsed ? 'w-[68px] px-2.5 py-3.5' : 'w-[252px] px-3.5 py-4'
          }`}
        >
          <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-0.5">
            <div
              className={`flex items-center mb-4 shrink-0 ${
                collapsed ? 'flex-col gap-2.5' : 'justify-between px-1'
              }`}
            >
              <button
                type="button"
                onClick={() => collapsed && setCollapsed(false)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                title={courseTitle}
                aria-label={courseTitle}
              >
                <div className="w-9 h-9 rounded-[11px] bg-[#141928] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Layers className="w-[17px] h-[17px] stroke-[1.75]" />
                </div>
                {!collapsed && (
                  <div className="text-left min-w-0">
                    <div className="text-[14.5px] font-semibold tracking-tight text-[#141928] truncate">
                      {courseTitle}
                    </div>
                    <div className="text-[11px] text-[#6E7C91] truncate">
                      {teacherRole === 'course_lead' ? '课程负责人工作台' : `任课教师 · ${activeMajor}`}
                    </div>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={collapsed ? '展开菜单' : '收起菜单'}
                title={collapsed ? '展开菜单' : '收起菜单'}
                className="w-8 h-8 rounded-[9px] flex items-center justify-center text-[#5F6D82] hover:text-[#141928] hover:bg-white/60 transition-colors cursor-pointer shrink-0"
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-[17px] h-[17px] stroke-[1.6]" />
                ) : (
                  <PanelLeftClose className="w-[17px] h-[17px] stroke-[1.6]" />
                )}
              </button>
            </div>

            {renderNavList(collapsed)}
            {!collapsed && renderRoleScopeCard()}
          </div>

          {renderBottomProfileButton(collapsed)}
        </aside>

        {/* RIGHT FULL-BLEED WORKSPACE AREA */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 no-print">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="打开菜单"
                className="lg:hidden w-9 h-9 rounded-[10px] glacial-card-subtle flex items-center justify-center text-[#141928] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4 stroke-[1.7]" />
              </button>

              <span className="text-[14px] font-semibold text-[#141928] truncate">
                {isProfileActive ? '我的' : navItems.find((n) => n.key === activeTab)?.label || courseTitle}
              </span>
              {teacherRole === 'instructor' && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-[7px] glacial-card-subtle text-[11px] text-[#5B687D]">
                  专业视角：{activeMajor}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {renderThemePillSwitcher()}

              <button
                type="button"
                onClick={onResetDemo}
                title="重置演示数据"
                aria-label="重置演示数据"
                className="w-8 h-8 rounded-[9px] glacial-card-subtle flex items-center justify-center text-[#5F6D82] hover:text-[#141928] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 stroke-[1.6]" />
              </button>

              <button
                type="button"
                onClick={onOpenStudentSimulator}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#141928] text-white text-[12.5px] font-medium shadow-[0_8px_20px_-8px_rgba(20,25,40,0.45)] hover:opacity-92 transition-opacity cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>模拟学生手机端</span>
              </button>
            </div>
          </header>

          <main
            className={`flex-1 mx-3 sm:mx-5 mb-0 lg:mb-5 mist-pane rounded-t-[20px] lg:rounded-[20px] min-w-0 ${
              flushMain
                ? 'overflow-hidden p-0'
                : 'p-4 sm:p-6 overflow-y-auto overscroll-contain pb-mobile-dock lg:pb-6'
            }`}
          >
            {children}
          </main>
        </div>
      </div>

      {/* MOBILE SLIDE-OUT DRAWER */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#0B0D13]/45 backdrop-blur-xs flex"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-[276px] max-w-[82vw] h-full unified-sidebar p-4 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between mb-4 px-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[10px] bg-[#141928] text-white flex items-center justify-center">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold text-[#141928]">{courseTitle}</div>
                    <div className="text-[11px] text-[#6E7C91]">教师工作台</div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭菜单"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-[8px] text-[#5F6D82] hover:bg-white/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderNavList(false, () => setMobileDrawerOpen(false))}
              {renderRoleScopeCard()}
            </div>
            {renderBottomProfileButton(false, () => setMobileDrawerOpen(false))}
          </div>
        </div>
      )}

      {/* MOBILE PINNED BOTTOM DOCK */}
      <nav
        aria-label="教师端底部导航"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 no-print mobile-glass-dock px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {navItems.slice(0, 5).map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeTab(item.key)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'glacial-card text-[#2F6ED4] font-medium'
                    : 'text-[#637288] border border-transparent'
                }`}
              >
                <span>{item.icon}</span>
                <span className="text-[10px] mt-0.5 leading-tight">{item.short}</span>
                {item.count !== undefined && item.count > 0 && !active && (
                  <span className="absolute top-1.5 right-3.5 w-1.5 h-1.5 rounded-full bg-[#8B93F6]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
