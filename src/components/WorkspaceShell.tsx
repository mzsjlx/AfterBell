import React, { useState } from 'react';
import {
  ChevronRight,
  Layers,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import { AnalogClockWidget, MinimalCalendarWidget } from './MinimalWidgets';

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
  markedDays?: number[];
  onOpenStudentSimulator: () => void;
  onResetDemo: () => void;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  courseTitle,
  teacherName,
  navItems,
  activeTab,
  onChangeTab,
  markedDays,
  onOpenStudentSimulator,
  onResetDemo,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const isProfileActive = activeTab === 'profile';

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
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#5694F2]" />
            )}
          </button>
        );
      })}
    </nav>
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
              <div className="text-[11px] text-[#6E7C91] truncate">{teacherName} · 课程与设置</div>
            </div>
          )}
        </div>
        {!isCompact && <ChevronRight className="w-3.5 h-3.5 text-[#7A869A] shrink-0" />}
      </button>
    </div>
  );

  return (
    <div className="relative w-full h-screen flex overflow-hidden">
      {/* Static GPU-cheap glacier atmospheric background */}
      <div className="fixed inset-0 pointer-events-none ambient-field -z-10" aria-hidden="true" />

      {/* Full-screen Frosted Glass Shell */}
      <div className="w-full h-full app-shell-full flex overflow-hidden">
        {/* UNIFIED COLLAPSIBLE SIDEBAR (Desktop) */}
        <aside
          className={`hidden lg:flex flex-col justify-between shrink-0 unified-sidebar transition-[width] duration-200 ease-out overflow-hidden no-print ${
            collapsed ? 'w-[68px] px-2.5 py-3.5' : 'w-[280px] px-3.5 py-4'
          }`}
        >
          <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-0.5">
            {/* Brand + Collapse Toggle Header */}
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
                    <div className="text-[11px] text-[#6E7C91] truncate">教师工作台</div>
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

            {/* Streamlined 5 Essential Nav Items */}
            {renderNavList(collapsed)}

            {/* Tactile Clock & Calendar (Visible when sidebar is expanded) */}
            {!collapsed && (
              <div className="mt-4 space-y-2.5 pt-3 border-t border-white/70">
                <AnalogClockWidget />
                <MinimalCalendarWidget markedDays={markedDays} />
              </div>
            )}
          </div>

          {/* Fixed Bottom-Left 「我的」 Entry */}
          {renderBottomProfileButton(collapsed)}
        </aside>

        {/* RIGHT FULL-BLEED WORKSPACE AREA */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          {/* Minimal Full-Width Top Bar */}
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
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onResetDemo}
                title="重置演示数据"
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

          {/* Main Full-Bleed Recessed Glass Workspace */}
          <main className="flex-1 mx-3 sm:mx-5 mb-0 lg:mb-5 mist-pane rounded-t-[20px] lg:rounded-[20px] p-4 sm:p-6 overflow-y-auto overscroll-contain pb-mobile-dock lg:pb-6 min-w-0">
            {children}
          </main>
        </div>
      </div>

      {/* MOBILE SLIDE-OUT DRAWER */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#141928]/25 backdrop-blur-xs flex"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-[276px] max-w-[82vw] h-full unified-sidebar bg-[#EEF4F9]/95 p-4 flex flex-col justify-between overflow-y-auto"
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
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-[8px] text-[#5F6D82] hover:bg-white/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderNavList(false, () => setMobileDrawerOpen(false))}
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
                    ? 'bg-white/78 text-[#2F6ED4] font-medium shadow-[0_4px_12px_-4px_rgba(24,48,78,0.14)] border border-white'
                    : 'text-[#637288] border border-transparent'
                }`}
              >
                <span>{item.icon}</span>
                <span className="text-[10px] mt-0.5 leading-tight">{item.short}</span>
                {item.count !== undefined && item.count > 0 && !active && (
                  <span className="absolute top-1.5 right-3.5 w-1.5 h-1.5 rounded-full bg-[#5694F2]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
