import React, { useState } from 'react';
import { Activity, ArrowLeft, Bug, Cpu, ShieldCheck } from 'lucide-react';
import { AppState } from '../../types';
import { HardwareSwitch, InlineThemeSwitcher, SpecularButton, SpotlightCard, StatusMark, StatusPill } from '../ui/Primitives';

interface OpsPortalProps {
  state: AppState;
  onBackToTeacher: () => void;
  onUpdateOpsConfig: (updater: (prev: AppState['opsConfig']) => AppState['opsConfig']) => void;
  onUpdateAIConfig: (updater: (prev: AppState['aiConfig']) => AppState['aiConfig']) => void;
  onResolveBug: (bugId: string) => void;
}

export const OpsPortal: React.FC<OpsPortalProps> = ({
  state,
  onBackToTeacher,
  onUpdateOpsConfig,
  onUpdateAIConfig,
  onResolveBug,
}) => {
  const [tab, setTab] = useState<'overview' | 'bugs' | 'ai_access'>('overview');
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <div className="min-h-dvh bg-[var(--l0-bg)] text-[var(--text-primary)]">
      <header className="h-[60px] sticky top-0 z-30 surface-glass border-b border-[var(--border)] px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SpecularButton variant="secondary" size="sm" onClick={onBackToTeacher}>
            <ArrowLeft size={14} />
            <span>返回教师工作台</span>
          </SpecularButton>
          <span className="text-[15px] font-semibold">运营与模型配置</span>
        </div>
        <InlineThemeSwitcher />
      </header>

      <main className="max-w-[1160px] mx-auto px-6 py-6 space-y-6">
        <div className="flex items-center gap-6 border-b border-[var(--border)]">
          {[
            { key: 'overview' as const, label: '运行统计', icon: Activity },
            { key: 'bugs' as const, label: 'Bug 反馈', icon: Bug },
            { key: 'ai_access' as const, label: '模型与权限', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`pb-3 text-[13.5px] font-medium inline-flex items-center gap-2 border-b-2 cursor-pointer ${
                  active ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-transparent text-[var(--text-secondary)]'
                }`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'overview' && (
          <div className="space-y-5 view-enter">
            <div className="grid grid-cols-4 gap-4">
              <SpotlightCard padding="p-4">
                <div className="text-[12px] text-[var(--text-muted)]">活跃班级</div>
                <div className="font-mono-num text-[26px] font-semibold mt-1">{state.classes.length}</div>
              </SpotlightCard>
              <SpotlightCard padding="p-4">
                <div className="text-[12px] text-[var(--text-muted)]">在读学生</div>
                <div className="font-mono-num text-[26px] font-semibold mt-1">{state.students.length}</div>
              </SpotlightCard>
              <SpotlightCard padding="p-4">
                <div className="text-[12px] text-[var(--text-muted)]">周均研学时长</div>
                <div className="font-mono-num text-[26px] font-semibold mt-1">4.6h</div>
              </SpotlightCard>
              <SpotlightCard padding="p-4">
                <div className="text-[12px] text-[var(--text-muted)]">待修复 Bug</div>
                <div className="font-mono-num text-[26px] font-semibold mt-1 text-[var(--accent)]">
                  {state.bugReports.filter((b) => b.severity !== '已解决').length}
                </div>
              </SpotlightCard>
            </div>

            <div className="surface-card p-5 divide-y divide-[var(--border)]">
              {[
                { key: 'autoNudge24h' as const, title: '每日 07:00 自动巡检草稿', desc: '仅生成待审草稿，不自动外发学生' },
                { key: 'antiCopyVerify' as const, title: '作业 10 秒验真追问', desc: '命中模板风险时触发理解验真' },
                { key: 'autoTeacherEscalate' as const, title: '高危错题预警置顶', desc: '错点 ≥3 模块自动置顶提醒' },
              ].map((item) => (
                <div key={item.key} className="py-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[14px] font-medium">{item.title}</div>
                    <div className="text-[12px] text-[var(--text-secondary)]">{item.desc}</div>
                  </div>
                  <HardwareSwitch
                    checked={state.opsConfig.automation[item.key]}
                    onChange={(checked) =>
                      onUpdateOpsConfig((prev) => ({
                        ...prev,
                        automation: { ...prev.automation, [item.key]: checked },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'bugs' && (
          <div className="surface-card overflow-hidden view-enter">
            <table className="hairline-table">
              <thead>
                <tr>
                  <th>反馈人</th>
                  <th>端</th>
                  <th>问题</th>
                  <th>状态</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {state.bugReports.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium">{b.reporter}</td>
                    <td><StatusPill label={b.platform} tone="neutral" /></td>
                    <td>{b.title}</td>
                    <td>
                      <StatusPill
                        label={b.severity}
                        tone={b.severity === '重点关注' ? 'danger' : b.severity === '已解决' ? 'positive' : 'accent'}
                      />
                    </td>
                    <td className="text-right">
                      {b.severity !== '已解决' && (
                        <SpecularButton variant="secondary" size="sm" onClick={() => onResolveBug(b.id)}>
                          已修复
                        </SpecularButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'ai_access' && (
          <div className="grid grid-cols-2 gap-5 view-enter">
            <div className="surface-card p-5 space-y-3.5">
              <div className="flex items-center gap-2 font-semibold">
                <Cpu size={16} className="text-[var(--accent)]" />
                <span>大模型接口配置</span>
              </div>
              <select
                value={state.aiConfig.mode}
                onChange={(e) => onUpdateAIConfig((prev) => ({ ...prev, mode: e.target.value as 'builtin' | 'custom' }))}
                className="w-full h-10 px-3 rounded-[11px] surface-recessed text-[13px] outline-none"
              >
                <option value="builtin" className="bg-[var(--l2-elevated)]">内置教学规则引擎</option>
                <option value="custom" className="bg-[var(--l2-elevated)]">自定义 OpenAI 兼容 API</option>
              </select>
              <input
                value={state.aiConfig.baseUrl}
                onChange={(e) => onUpdateAIConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                className="w-full h-10 px-3 rounded-[11px] surface-recessed text-[13px] font-mono-num outline-none"
              />
              <input
                value={state.aiConfig.model}
                onChange={(e) => onUpdateAIConfig((prev) => ({ ...prev, model: e.target.value }))}
                className="w-full h-10 px-3 rounded-[11px] surface-recessed text-[13px] font-mono-num outline-none"
              />
              <SpecularButton
                variant="primary"
                size="sm"
                onClick={() => {
                  setSavedNotice(true);
                  window.setTimeout(() => setSavedNotice(false), 1500);
                }}
              >
                {savedNotice ? (
                  <>
                    <StatusMark size={14} />
                    <span>已保存</span>
                  </>
                ) : (
                  <span>保存配置</span>
                )}
              </SpecularButton>
            </div>

            <div className="surface-card p-5 space-y-3">
              <div className="font-semibold">助教权限</div>
              <div className="divide-y divide-[var(--border)]">
                {state.opsConfig.assistants.map((ast) => (
                  <div key={ast.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-[14px]">{ast.name}</div>
                      <div className="text-[12px] text-[var(--text-secondary)]">{ast.roleTitle}</div>
                    </div>
                    <HardwareSwitch
                      size="sm"
                      checked={ast.active}
                      onChange={(checked) =>
                        onUpdateOpsConfig((prev) => ({
                          ...prev,
                          assistants: prev.assistants.map((a) => (a.id === ast.id ? { ...a, active: checked } : a)),
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
