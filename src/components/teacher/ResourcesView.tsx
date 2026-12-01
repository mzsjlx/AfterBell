import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  Cpu,
  Download,
  FileText,
  Film,
  FlaskConical,
  FolderOpen,
  Plus,
  Presentation,
  X,
} from 'lucide-react';
import { AppState, ResourceFile, ResourceFileType } from '../../types';
import { getResourceSquircleProps, SquircleIcon, SquircleTone } from '../ui/IconTiles';
import {
  EmptyState,
  HardwareSwitch,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
  WarmTooltip,
} from '../ui/Primitives';

interface ResourcesViewProps {
  state: AppState;
  initialQuery?: string;
  onToggleMountAI: (id: string, mounted: boolean) => void;
  onTogglePublishPlaza: (id: string, published: boolean) => void;
  onToggleBookmark: (id: string) => void;
  onUploadResource: (file: Omit<ResourceFile, 'id' | 'likes'>) => void;
}

type FolderKey = 'PPT' | 'PDF' | '实践案例' | '演示视频' | 'ai_mounted' | 'bookmarked';

interface FolderDef {
  key: FolderKey;
  title: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  tone: SquircleTone;
  match: (r: ResourceFile) => boolean;
}

const RESOURCE_FOLDERS: FolderDef[] = [
  { key: 'PPT', title: '课程课件', icon: Presentation, tone: 'amber', match: (r) => r.fileType === 'PPT' },
  {
    key: 'PDF',
    title: '讲义真题',
    icon: FileText,
    tone: 'blue',
    match: (r) => r.fileType !== 'PPT' && r.fileType !== '实践案例' && r.fileType !== '演示视频',
  },
  { key: '实践案例', title: '实验案例', icon: FlaskConical, tone: 'mint', match: (r) => r.fileType === '实践案例' },
  { key: '演示视频', title: '演示视频', icon: Film, tone: 'lavender', match: (r) => r.fileType === '演示视频' },
  { key: 'ai_mounted', title: 'AI 知识库', icon: Cpu, tone: 'copper', match: (r) => r.mountedToAI },
  { key: 'bookmarked', title: '我的收藏', icon: Bookmark, tone: 'vermilion', match: (r) => !!r.bookmarked },
];

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  state,
  initialQuery = '',
  onToggleMountAI,
  onTogglePublishPlaza,
  onToggleBookmark,
  onUploadResource,
}) => {
  const [search, setSearch] = useState(initialQuery);
  const [activeFolder, setActiveFolder] = useState<FolderKey | null>(null);
  const [kpFilter, setKpFilter] = useState<string>('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<ResourceFileType>('PDF');
  const [newKp, setNewKp] = useState(state.knowledgePoints[0]?.id || 'kp-kcl');
  const [newSummary, setNewSummary] = useState('');

  const isSearching = search.trim().length > 0;
  const activeFolderObj = RESOURCE_FOLDERS.find((f) => f.key === activeFolder) || null;
  const previewItem = state.resources.find((r) => r.id === previewId) || null;

  const secondLevelFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.resources.filter((r) => {
      if (activeFolderObj && !isSearching && !activeFolderObj.match(r)) return false;
      if (kpFilter !== 'all' && r.kpId !== kpFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.summary} ${r.chapter} ${r.uploaderName} ${r.fileType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.resources, activeFolderObj, isSearching, kpFilter, search]);

  const handleDownload = (id: string) => {
    setDownloadedId(id);
    window.setTimeout(() => setDownloadedId((cur) => (cur === id ? null : cur)), 1500);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const kpObj = state.knowledgePoints.find((k) => k.id === newKp);
    onUploadResource({
      name: newName.trim(),
      fileType: newType,
      sizeLabel: '1.6 MB',
      kpId: newKp,
      chapter: kpObj?.chapter || '第 1 章',
      source: '本校',
      uploaderName: state.opsConfig.teacherName,
      uploadedAt: '刚刚',
      summary: newSummary.trim() || '课程资料已入库，支持学生查阅与 AI 助教挂载。',
      publishedToPlaza: true,
      mountedToAI: true,
      bookmarked: false,
    });
    setNewName('');
    setNewSummary('');
    setUploadOpen(false);
    const nextFolder: FolderKey =
      newType === 'PPT' || newType === '实践案例' || newType === '演示视频' ? newType : 'PDF';
    setActiveFolder(nextFolder);
  };

  return (
    <div className="space-y-5">
      {/* Clean Header + Fast Cross-Folder Search + Upload */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="melodify-bar" />
          <div>
            <h1 className="text-[22px] font-bold tracking-[-0.015em] text-[var(--brand-ink)]">课程资料库</h1>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
              {activeFolderObj && !isSearching
                ? `${activeFolderObj.title} · 收录 ${secondLevelFiles.length} 份资料`
                : `共 ${state.resources.length} 份课程资源 · 点选图标进入二级目录`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <RecessedSearchInput
            value={search}
            onChange={setSearch}
            placeholder="跨目录搜索课件、讲义、章节…"
            className="w-[260px]"
          />
          <SpecularButton variant="primary" size="sm" onClick={() => setUploadOpen(true)}>
            <Plus size={14} />
            <span>上传资料</span>
          </SpecularButton>
        </div>
      </div>

      {/* ==================== LEVEL 1: ICON-DRIVEN DIRECTORY FOLDERS (ULTRA-LOW TEXT!) ==================== */}
      {!activeFolderObj && !isSearching ? (
        <section className="grid grid-cols-2 lg:grid-cols-3 gap-5 view-enter">
          {RESOURCE_FOLDERS.map((folder) => {
            const count = state.resources.filter(folder.match).length;
            return (
              <button
                key={folder.key}
                type="button"
                onClick={() => {
                  setKpFilter('all');
                  setActiveFolder(folder.key);
                }}
                className="melodify-glass melodify-glass-hover p-7 flex flex-col items-center text-center gap-4 cursor-pointer group"
              >
                <div className="group-hover:scale-105 transition-transform duration-200">
                  <SquircleIcon icon={folder.icon} tone={folder.tone} size="xl" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-[16.5px] font-bold text-[var(--brand-ink)]">{folder.title}</h2>
                  <div className="inline-flex items-center gap-1 text-[12px] font-mono-num text-[var(--text-muted)]">
                    <span>{count} 份文件</span>
                    <ChevronRight
                      size={13}
                      className="text-[var(--accent)] opacity-70 group-hover:translate-x-0.5 transition-transform"
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      ) : (
        /* ==================== LEVEL 2: CLEAN SUB-FOLDER FILE COLLECTION ==================== */
        <section className="space-y-4 view-enter">
          {/* Breadcrumb + Chapter Pills */}
          <div className="surface-card px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveFolder(null);
                  setSearch('');
                  setKpFilter('all');
                }}
                className="h-8 px-3 rounded-full specular-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft size={14} />
                <span>返回目录</span>
              </button>
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--brand-ink)]">
                <FolderOpen size={16} className="text-[var(--accent)]" />
                <span>{isSearching ? `搜索「${search.trim()}」` : activeFolderObj?.title}</span>
                <span className="font-mono-num text-[12px] text-[var(--text-muted)] font-normal">
                  ({secondLevelFiles.length})
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setKpFilter('all')}
                className={`h-7 px-3 rounded-full text-[11.5px] whitespace-nowrap cursor-pointer transition-colors ${
                  kpFilter === 'all'
                    ? 'bg-[var(--accent)] text-white font-medium'
                    : 'bg-white/65 border border-white text-[var(--text-secondary)] hover:bg-white'
                }`}
              >
                全部章节
              </button>
              {state.knowledgePoints.map((kp) => (
                <button
                  key={kp.id}
                  type="button"
                  onClick={() => setKpFilter(kp.id)}
                  className={`h-7 px-3 rounded-full text-[11.5px] whitespace-nowrap cursor-pointer transition-colors ${
                    kpFilter === kp.id
                      ? 'bg-[var(--accent)] text-white font-medium'
                      : 'bg-white/65 border border-white text-[var(--text-secondary)] hover:bg-white'
                  }`}
                >
                  {kp.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {secondLevelFiles.length === 0 ? (
            <EmptyState
              title="该目录下暂无匹配文件"
              description="试试清空筛选词，或直接上传新资料。"
              action={
                <SpecularButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setKpFilter('all');
                  }}
                >
                  重置筛选
                </SpecularButton>
              }
            />
          ) : (
            <div className="surface-card overflow-x-auto">
              <table className="hairline-table">
                <thead>
                  <tr>
                    <th>文件名称</th>
                    <th className="whitespace-nowrap">章节</th>
                    <th className="whitespace-nowrap">大小 · 更新</th>
                    <th className="whitespace-nowrap">挂载 AI</th>
                    <th className="whitespace-nowrap">学生可见</th>
                    <th className="whitespace-nowrap !text-right">快捷操作</th>
                  </tr>
                </thead>
                <tbody>
                  {secondLevelFiles.map((res) => {
                    const sq = getResourceSquircleProps(res.fileType);
                    return (
                      <tr
                        key={res.id}
                        onClick={() => setPreviewId(res.id)}
                        className="cursor-pointer"
                      >
                        <td>
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <SquircleIcon icon={sq.icon} tone={sq.tone} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[13.5px] text-[var(--brand-ink)] truncate max-w-[300px]">
                                {res.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <StatusPill label={res.chapter} tone="neutral" />
                        </td>
                        <td className="whitespace-nowrap font-mono-num text-[12px] text-[var(--text-secondary)]">
                          {res.sizeLabel} · {res.uploadedAt}
                        </td>
                        <td className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <HardwareSwitch
                            size="sm"
                            checked={res.mountedToAI}
                            onChange={(v) => onToggleMountAI(res.id, v)}
                            label={res.mountedToAI ? '已挂载' : '未挂载'}
                          />
                        </td>
                        <td className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <HardwareSwitch
                            size="sm"
                            checked={res.publishedToPlaza}
                            onChange={(v) => onTogglePublishPlaza(res.id, v)}
                            label={res.publishedToPlaza ? '已开放' : '仅教师'}
                          />
                        </td>
                        <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownload(res.id)}
                              className="h-8 px-3 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors inline-flex items-center gap-1 text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {downloadedId === res.id ? <StatusMark size={12} /> : <Download size={12} />}
                              <span>{downloadedId === res.id ? '已下' : '下载'}</span>
                            </button>
                            <WarmTooltip label={res.bookmarked ? '取消收藏' : '收藏到我的目录'}>
                              <button
                                type="button"
                                aria-label={res.bookmarked ? '取消收藏' : '收藏'}
                                onClick={() => onToggleBookmark(res.id)}
                                className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                                  res.bookmarked
                                    ? 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--positive)]'
                                    : 'bg-white/75 border-white text-[var(--text-secondary)] hover:text-[var(--brand-ink)]'
                                }`}
                              >
                                <Bookmark size={13} strokeWidth={1.75} fill={res.bookmarked ? 'currentColor' : 'none'} />
                              </button>
                            </WarmTooltip>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* File Detail Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewId(null)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[440px] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                {(() => {
                  const sq = getResourceSquircleProps(previewItem.fileType);
                  return <SquircleIcon icon={sq.icon} tone={sq.tone} size="lg" badge={sq.badge} />;
                })()}
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--brand-ink)] leading-snug">{previewItem.name}</h3>
                  <div className="text-[12px] text-[var(--text-muted)] mt-1">
                    {previewItem.uploaderName} · {previewItem.uploadedAt} · {previewItem.sizeLabel}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewId(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--neutral-soft)] cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <StatusPill label={previewItem.chapter} tone="neutral" />
              <StatusPill label={previewItem.publishedToPlaza ? '学生可见' : '仅教师可见'} tone="accent" />
              {previewItem.mountedToAI && <StatusPill label="已挂载 AI" tone="positive" />}
            </div>
            <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">{previewItem.summary}</p>
            <div className="pt-2 flex justify-end gap-2">
              <SpecularButton
                variant="secondary"
                size="sm"
                onClick={() => onToggleBookmark(previewItem.id)}
              >
                <Bookmark size={13} fill={previewItem.bookmarked ? 'currentColor' : 'none'} />
                <span>{previewItem.bookmarked ? '已收藏' : '收藏'}</span>
              </SpecularButton>
              <SpecularButton variant="primary" size="sm" onClick={() => handleDownload(previewItem.id)}>
                {downloadedId === previewItem.id ? <StatusMark size={13} /> : <Download size={13} />}
                <span>{downloadedId === previewItem.id ? '已下载' : '下载文件'}</span>
              </SpecularButton>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setUploadOpen(false)}
        >
          <form
            onSubmit={handleUpload}
            onClick={(e) => e.stopPropagation()}
            className="surface-elevated view-enter w-full max-w-[440px] p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)]">
              <h3 className="text-[16px] font-semibold text-[var(--brand-ink)]">上传课程资料</h3>
              <button type="button" onClick={() => setUploadOpen(false)} className="text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="资料标题，如：第七章二阶电路例题"
              className="w-full h-10 px-3.5 rounded-[12px] surface-recessed text-[13px] outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              {(['PDF', 'PPT', '实践案例', '演示视频'] as ResourceFileType[]).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setNewType(tp)}
                  className={`h-9 rounded-[11px] border text-[12.5px] font-medium cursor-pointer transition-colors ${
                    newType === tp
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-white/70 border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {state.knowledgePoints.map((kp) => (
                <button
                  key={kp.id}
                  type="button"
                  onClick={() => setNewKp(kp.id)}
                  className={`h-7 px-2.5 rounded-full text-[11.5px] cursor-pointer ${
                    newKp === kp.id
                      ? 'bg-[var(--accent)] text-white font-medium'
                      : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                  }`}
                >
                  {kp.shortLabel}
                </button>
              ))}
            </div>
            <input
              maxLength={40}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="一句话简介（选填）"
              className="w-full h-10 px-3.5 rounded-[12px] surface-recessed text-[13px] outline-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <SpecularButton type="button" variant="ghost" size="sm" onClick={() => setUploadOpen(false)}>
                取消
              </SpecularButton>
              <SpecularButton type="submit" variant="primary" size="sm">
                入库并挂载 AI
              </SpecularButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
