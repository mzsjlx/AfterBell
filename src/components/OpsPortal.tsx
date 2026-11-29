import React, { useEffect, useState } from 'react';
import { Copy, Loader2, Printer, RefreshCw, Shield, Sparkles } from 'lucide-react';
import { generateTeacherReport } from '../services/aiService';
import { AIConfig, AppState, OpsConfig } from '../types';
import { MinimalSwitch, StatusDot } from './MinimalWidgets';

export type ProfileSection = 'course' | 'automation' | 'reports' | 'ai';

interface OpsPortalProps {
  state: AppState;
  initialSection?: ProfileSection;
  onUpdateOpsConfig: (next: OpsConfig) => void;
  onUpdateAIConfig: (next: AIConfig) => void;
  onRunAutoSweep: () => number;
  showToast: (msg: string) => void;
}

export const OpsPortal: React.FC<OpsPortalProps> = ({
  state,
  initialSection = 'course',
  onUpdateOpsConfig,
  onUpdateAIConfig,
  onRunAutoSweep,
  showToast,
}) => {
  const { opsConfig, aiConfig, nudgeLogs, students, resources } = state;
  const [section, setSection] = useState<ProfileSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [localOps, setLocalOps] = useState<OpsConfig>(opsConfig);
  const [localAI, setLocalAI] = useState<AIConfig>(aiConfig);

  const [reportType, setReportType] = useState<'mastery' | 'support'>('mastery');
  const [reportContent, setReportContent] = useState('');
  const [generatingReport, setGeneratingReport] = useState(false);

  const toggleAuto = (key: keyof OpsConfig['automation']) => {
    const next: OpsConfig = {
      ...localOps,
      automation: { ...localOps.automation, [key]: !localOps.automation[key] },
    };
    setLocalOps(next);
    onUpdateOpsConfig(next);
    showToast('已更新策略');
  };

  const handleGenerateReport = async (type: 'mastery' | 'support') => {
    setReportType(type);
    setGeneratingReport(true);
    const text = await generateTeacherReport(type, state);
    setReportContent(text);
    setGeneratingReport(false);
  };

  return (
    <div className="space-y-5">
      {/* Teacher Profile Hero Card */}
      <div className="glacial-card rounded-[20px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-13 h-13 rounded-[16px] bg-[#141928] text-white flex items-center justify-center text-[20px] font-semibold">
            {opsConfig.teacherName.slice(0, 1)}
          </div>
          <div>
            <div className="text-[17px] font-semibold text-[#1E2D45]">{opsConfig.teacherName}</div>
            <div className="text-[12.5px] text-[#6B7D95] mt-0.5">
              {opsConfig.courseTitle} · {opsConfig.semester}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 text-center tabular">
          <div>
            <div className="text-[18px] font-semibold text-[#1E2D45]">{students.length}</div>
            <div className="text-[11px] text-[#74869D]">班级人数</div>
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#1E2D45]">{resources.length}</div>
            <div className="text-[11px] text-[#74869D]">资料库文件</div>
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#1E2D45]">
              {resources.filter((r) => r.publishedToPlaza).length}
            </div>
            <div className="text-[11px] text-[#74869D]">广场公开</div>
          </div>
        </div>
      </div>

      {/* Sub-Section Switch */}
      <div className="inline-flex flex-wrap p-0.5 rounded-[10px] glass-track">
        {(
          [
            { key: 'course', label: '课程与助教' },
            { key: 'automation', label: '自动巡检' },
            { key: 'reports', label: '教研台账导出' },
            { key: 'ai', label: '模型直连' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSection(t.key)}
            className={`px-3 py-1.5 rounded-[7px] text-[12px] cursor-pointer ${
              section === t.key ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* COURSE & ASSISTANTS */}
      {section === 'course' && (
        <div className="space-y-4">
          <div className="glacial-card rounded-[16px] p-4 sm:p-5 space-y-3.5 text-[13px]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#74869D] mb-1">课程名称</label>
                <input
                  type="text"
                  value={localOps.courseTitle}
                  onChange={(e) => setLocalOps({ ...localOps, courseTitle: e.target.value })}
                  className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#74869D] mb-1">学期</label>
                <input
                  type="text"
                  value={localOps.semester}
                  onChange={(e) => setLocalOps({ ...localOps, semester: e.target.value })}
                  className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#74869D] mb-1">主讲教师</label>
                <input
                  type="text"
                  value={localOps.teacherName}
                  onChange={(e) => setLocalOps({ ...localOps, teacherName: e.target.value })}
                  className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/75">
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#74869D]">入班码</span>
                <span className="id-chip px-2.5 py-1 rounded-[7px] text-[12px] font-medium tabular">
                  {localOps.inviteCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(localOps.inviteCode);
                    showToast('已复制入班码');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-white/75 border border-white text-[11.5px] text-[#1E2D45] cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> 复制
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const code = `2026-${Math.floor(1000 + Math.random() * 9000)}`;
                    const next = { ...localOps, inviteCode: code };
                    setLocalOps(next);
                    onUpdateOpsConfig(next);
                    showToast(`新入班码：${code}`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-white/75 border border-white text-[11.5px] text-[#1E2D45] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> 刷新
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateOpsConfig(localOps);
                    showToast('课程信息已保存');
                  }}
                  className="px-3 py-1 rounded-[7px] bg-[#141928] text-white text-[11.5px] font-medium cursor-pointer"
                >
                  保存
                </button>
              </div>
            </div>
          </div>

          <div className="glacial-card rounded-[16px] divide-y divide-white/75">
            {localOps.assistants.map((ast) => (
              <div key={ast.id} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-medium text-[#1E2D45]">{ast.name}</div>
                  <div className="text-[11.5px] text-[#74869D]">{ast.roleTitle}</div>
                </div>
                <div className="flex items-center gap-2 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...localOps,
                        assistants: localOps.assistants.map((a) =>
                          a.id === ast.id ? { ...a, canReviewDrafts: !a.canReviewDrafts } : a
                        ),
                      };
                      setLocalOps(next);
                      onUpdateOpsConfig(next);
                      showToast('已更新助教权限');
                    }}
                    className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                      ast.canReviewDrafts ? 'bg-[#141928] text-white' : 'bg-white/75 border border-white text-[#4C586D]'
                    }`}
                  >
                    {ast.canReviewDrafts ? '可初审作业' : '仅查看'}
                  </button>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] glass-well text-[#6B7D95]">
                    <Shield className="w-3 h-3" /> 备注锁定
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AUTOMATION */}
      {section === 'automation' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const n = onRunAutoSweep();
                showToast(`已巡检并触达 ${n} 位需关注学生`);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-[#141928] text-white text-[12px] font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>立即巡检</span>
            </button>
          </div>

          <div className="glacial-card rounded-[16px] divide-y divide-white/75">
            {(
              [
                { key: 'autoNudge24h', title: '截止前 24 小时自动提醒' },
                { key: 'autoBreakdownTask', title: '拖延任务自动拆解首步卡' },
                { key: 'autoBuddyPing', title: '3 日未练习触发搭子提醒' },
                { key: 'autoTeacherEscalate', title: '多点做错自动推送教师关注' },
                { key: 'antiCopyVerify', title: '作业提交强制 10 秒验真' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-[13px] text-[#1E2D45]">{item.title}</span>
                <MinimalSwitch
                  checked={localOps.automation[item.key]}
                  onChange={() => toggleAuto(item.key)}
                  label={item.title}
                />
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[#74869D] px-1">触达日志</div>
            {nudgeLogs.map((log) => (
              <div
                key={log.id}
                className="glacial-card-subtle rounded-[11px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12.5px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <StatusDot
                    tone={log.stage === 'teacher_alert' ? 'risk' : log.stage === 'buddy_ping' ? 'warn' : 'ok'}
                  />
                  <span className="font-medium text-[#1E2D45] shrink-0">{log.studentName}</span>
                  <span className="text-[#5B6D86] truncate">{log.message}</span>
                </div>
                <span className="text-[11px] text-[#8B97AA] tabular shrink-0">{log.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REPORTS */}
      {section === 'reports' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleGenerateReport('mastery')}
              className={`px-3.5 py-1.5 rounded-[9px] text-[12px] font-medium cursor-pointer ${
                reportType === 'mastery' && reportContent
                  ? 'bg-[#141928] text-white'
                  : 'bg-white/75 border border-white text-[#2C3F59]'
              }`}
            >
              生成错题与学情报告
            </button>
            <button
              type="button"
              onClick={() => handleGenerateReport('support')}
              className={`px-3.5 py-1.5 rounded-[9px] text-[12px] font-medium cursor-pointer ${
                reportType === 'support' && reportContent
                  ? 'bg-[#141928] text-white'
                  : 'bg-white/75 border border-white text-[#2C3F59]'
              }`}
            >
              生成重点帮扶台账
            </button>
          </div>

          <div className="glacial-card rounded-[16px] overflow-hidden">
            {reportContent && (
              <div className="px-4 py-2.5 border-b border-white/75 flex justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(reportContent);
                    showToast('已复制全文');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-white/75 border border-white text-[11.5px] text-[#1E2D45] cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> 复制
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#141928] text-white text-[11.5px] cursor-pointer"
                >
                  <Printer className="w-3 h-3" /> 打印
                </button>
              </div>
            )}
            <div className="p-5 min-h-[200px]">
              {generatingReport ? (
                <div className="py-10 flex items-center justify-center gap-2 text-[12.5px] text-[#6B7D95]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>生成中…</span>
                </div>
              ) : reportContent ? (
                <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[#222B3D] leading-relaxed">
                  {reportContent}
                </pre>
              ) : (
                <div className="py-10 text-center text-[12.5px] text-[#7A8DA6]">点击上方按钮即可基于最新数据生成文档</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI MODEL */}
      {section === 'ai' && (
        <div className="glacial-card rounded-[16px] p-4 sm:p-5 space-y-4">
          <div className="inline-flex p-0.5 rounded-[10px] glass-track">
            <button
              type="button"
              onClick={() => setLocalAI({ ...localAI, mode: 'builtin' })}
              className={`px-3 py-1.5 rounded-[7px] text-[12.5px] cursor-pointer ${
                localAI.mode === 'builtin' ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
              }`}
            >
              内置演示引擎
            </button>
            <button
              type="button"
              onClick={() => setLocalAI({ ...localAI, mode: 'custom' })}
              className={`px-3 py-1.5 rounded-[7px] text-[12.5px] cursor-pointer ${
                localAI.mode === 'custom' ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
              }`}
            >
              兼容接口直连
            </button>
          </div>

          {localAI.mode === 'custom' && (
            <div className="space-y-3 text-[13px]">
              <div className="flex gap-1.5 text-[11.5px]">
                {[
                  { name: '深度求索', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
                  { name: '通义千问', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
                  { name: '标准接口', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
                ].map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setLocalAI({ ...localAI, baseUrl: p.url, model: p.model })}
                    className="px-2.5 py-1 rounded-[7px] bg-white/75 border border-white text-[#1E2D45] hover:bg-white cursor-pointer"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-[11px] text-[#74869D] mb-1">接口地址</label>
                <input
                  type="text"
                  value={localAI.baseUrl}
                  onChange={(e) => setLocalAI({ ...localAI, baseUrl: e.target.value })}
                  className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95 font-mono text-[12px]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#74869D] mb-1">密钥（仅存本机）</label>
                  <input
                    type="password"
                    value={localAI.apiKey}
                    onChange={(e) => setLocalAI({ ...localAI, apiKey: e.target.value })}
                    placeholder="输入接口密钥…"
                    className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95 font-mono text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#74869D] mb-1">模型名称</label>
                  <input
                    type="text"
                    value={localAI.model}
                    onChange={(e) => setLocalAI({ ...localAI, model: e.target.value })}
                    className="w-full rounded-[9px] bg-white/60 border border-white/85 px-3 py-2 outline-none focus:bg-white/95 font-mono text-[12px]"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onUpdateAIConfig(localAI);
                showToast(localAI.mode === 'custom' && localAI.apiKey ? '已连接外部模型' : '已切换内置引擎');
              }}
              className="px-4 py-1.5 rounded-[9px] bg-[#141928] text-white text-[12px] font-medium cursor-pointer"
            >
              保存设置
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
