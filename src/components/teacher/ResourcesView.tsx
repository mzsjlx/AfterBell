import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Grid2X2,
  List,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppState, MaterialGrant, ResourceFile } from '../../types';
import { LOCAL_TEACHER } from '../../services/materialLibrary';
import { TEACHER_ASSET_BASE } from './TeacherEditorialAssets';

const TABS = ['资料库', '我上传的', '我收藏的', '共享给我'] as const;
type ResourceTab = (typeof TABS)[number];

export interface LibraryProps {
  state: AppState;
  initialQuery?: string;
  onUpdate: (ids: string[], fields: Pick<ResourceFile, 'folder' | 'tags' | 'removedFromLibrary'>) => void;
  onCreateFolder: (path: string) => void;
  onGrant: (id: string, kind: MaterialGrant['kind'], target: string, enabled: boolean) => void;
  onToggleMountAI: (id: string, enabled: boolean) => void;
  onTogglePublishPlaza: (id: string, enabled: boolean) => void;
  onToggleBookmark: (id: string) => void;
  onUploadResource: (r: ResourceFile) => void;
  onUseAI: (id: string, task: string) => void;
  shareClasses: AppState['classes'];
}

interface CuratedDoc {
  id: string;
  title: string;
  ext: 'PDF' | 'PPTX' | 'DOCX' | 'XLSX';
  size: string;
  updatedLabel: string;
  updatedOrder: number;
  author: string;
  folder: string;
  tags: string[];
  sourceTab: ('我上传的' | '我收藏的' | '共享给我')[];
  previewImg: string;
  sharedClasses: string[];
  sharedTeachers: string[];
  mountedToAI: boolean;
  bookmarked: boolean;
  summary: string;
}

const PLAZA = `${TEACHER_ASSET_BASE}/plaza`;

const INITIAL_DOCS: CuratedDoc[] = [
  {
    id: 'doc-thevenin',
    title: '戴维南定理实验教学设计',
    ext: 'PDF',
    size: '3.4 MB',
    updatedLabel: '今天 10:24',
    updatedOrder: 7,
    author: '李思瑶',
    folder: '电路原理',
    tags: ['第四章', '实验设计'],
    sourceTab: ['我上传的', '我收藏的', '共享给我'],
    previewImg: `${TEACHER_ASSET_BASE}/res-preview-lab.jpg`,
    sharedClasses: ['电气2401班', '自动化2402班'],
    sharedTeachers: ['李思瑶'],
    mountedToAI: true,
    bookmarked: true,
    summary: '围绕含独立源与受控源二端网络的戴维南等效验证实验，包含 12V 直流稳压电源设置、面包板连线检查与示波器对照波形分析。',
  },
  {
    id: 'doc-first-order',
    title: '一阶电路课堂课件',
    ext: 'PPTX',
    size: '12.8 MB',
    updatedLabel: '今天 09:17',
    updatedOrder: 6,
    author: '周明远',
    folder: '电路原理',
    tags: ['第六章', '课件'],
    sourceTab: ['我上传的'],
    previewImg: `${PLAZA}/res-cover-2.jpg`,
    sharedClasses: ['电气2401班'],
    sharedTeachers: ['张晓东'],
    mountedToAI: true,
    bookmarked: false,
    summary: '系统讲授换路定则、三要素法初始值与稳态值求解及时间常数物理意义。',
  },
  {
    id: 'doc-oscilloscope',
    title: '示波器操作指南',
    ext: 'PDF',
    size: '5.1 MB',
    updatedLabel: '昨天 16:08',
    updatedOrder: 5,
    author: '周明远',
    folder: '电路原理',
    tags: ['实验仪器', '安全规范'],
    sourceTab: ['我上传的', '我收藏的'],
    previewImg: `${PLAZA}/res-cover-1.jpg`,
    sharedClasses: ['电气2401班', '测控2401班'],
    sharedTeachers: [],
    mountedToAI: true,
    bookmarked: true,
    summary: '双踪示波器触发模式、探头 10× 衰减校准与交流耦合波形稳定调试步骤。',
  },
  {
    id: 'doc-ac-quiz',
    title: '交流电路随堂练习',
    ext: 'DOCX',
    size: '1.9 MB',
    updatedLabel: '昨天 14:26',
    updatedOrder: 4,
    author: '周明远',
    folder: '电路原理',
    tags: ['正弦稳态', '习题'],
    sourceTab: ['我上传的'],
    previewImg: `${PLAZA}/exp-thumb-2.jpg`,
    sharedClasses: ['电气2401班'],
    sharedTeachers: [],
    mountedToAI: false,
    bookmarked: false,
    summary: '精选 6 道相量法与复阻抗串并联随堂微测题，含易错步解析。',
  },
  {
    id: 'doc-record-sheet',
    title: '实验测量记录表',
    ext: 'XLSX',
    size: '522 KB',
    updatedLabel: '1月14日 11:03',
    updatedOrder: 3,
    author: '王睿',
    folder: '电路原理',
    tags: ['实验模板'],
    sourceTab: ['我收藏的', '共享给我'],
    previewImg: `${PLAZA}/res-cover-3.jpg`,
    sharedClasses: ['电气2401班'],
    sharedTeachers: ['王睿'],
    mountedToAI: true,
    bookmarked: true,
    summary: '自动计算实验测量电压 U(V)、电流 I(mA) 及拟合等效内阻 R(Ω) 的标准工作表。',
  },
  {
    id: 'doc-node-notes',
    title: '节点电压法教学笔记',
    ext: 'DOCX',
    size: '3.6 MB',
    updatedLabel: '1月13日 15:20',
    updatedOrder: 2,
    author: '周明远',
    folder: '电路原理',
    tags: ['第三章', '教学笔记'],
    sourceTab: ['我上传的'],
    previewImg: `${PLAZA}/exp-hero.jpg`,
    sharedClasses: ['电气2401班', '自动化2402班'],
    sharedTeachers: [],
    mountedToAI: true,
    bookmarked: false,
    summary: '针对无伴电压源参考节点选取技巧与受控源补充方程列写要点的板书整理。',
  },
  {
    id: 'doc-final-outline',
    title: '期末复习提纲',
    ext: 'PDF',
    size: '2.7 MB',
    updatedLabel: '1月12日 10:05',
    updatedOrder: 1,
    author: '周明远',
    folder: '电路原理',
    tags: ['期末复习', '重点汇总'],
    sourceTab: ['我上传的', '我收藏的'],
    previewImg: `${TEACHER_ASSET_BASE}/hw-notebook-cover.png`,
    sharedClasses: ['电气2401班', '自动化2402班', '测控2401班'],
    sharedTeachers: ['李思瑶', '陈晨'],
    mountedToAI: true,
    bookmarked: true,
    summary: '覆盖基尔霍夫、节点网孔、戴维南等效、一阶暂态与正弦相量全册核心考点与真题清单。',
  },
];

const FileBadge: React.FC<{ ext: CuratedDoc['ext'] }> = ({ ext }) => {
  if (ext === 'PDF') {
    return (
      <span className="w-[30px] h-[32px] rounded-[7px] bg-[#E5685C] text-white inline-flex items-center justify-center shrink-0 shadow-2xs">
        <svg viewBox="0 0 20 20" className="w-[17px] h-[17px]" fill="none" aria-hidden="true">
          <path
            d="M10 4.5C9 7.8 7.5 11.4 5.2 13.8C7.8 12.6 11.8 11.8 14.8 12.6C12.2 10.6 10.6 7.4 10 4.5Z"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  if (ext === 'PPTX') {
    return (
      <span className="w-[30px] h-[32px] rounded-[7px] bg-[#E6783D] text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0 shadow-2xs">
        P
      </span>
    );
  }
  if (ext === 'DOCX') {
    return (
      <span className="w-[30px] h-[32px] rounded-[7px] bg-[#4A7CE2] text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0 shadow-2xs">
        W
      </span>
    );
  }
  return (
    <span className="w-[30px] h-[32px] rounded-[7px] bg-[#439A62] text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0 shadow-2xs">
      X
    </span>
  );
};

export function ResourcesView(props: LibraryProps) {
  const [docs, setDocs] = useState<CuratedDoc[]>(INITIAL_DOCS);
  const [tab, setTab] = useState<ResourceTab>('资料库');
  const [search, setSearch] = useState(props.initialQuery ?? '');
  const [folderFilter, setFolderFilter] = useState<string>('全部');
  const [tagFilter, setTagFilter] = useState<string>('全部');
  const [typeFilter, setTypeFilter] = useState<string>('全部');
  const [openMenu, setOpenMenu] = useState<null | 'folder' | 'tag' | 'type' | 'use_ai'>(null);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_DOCS[0].id);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [gridView, setGridView] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);
  const [folders, setFolders] = useState<string[]>(['电路原理', '实验指导书', '期末题库']);

  // Modals & Popovers
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('正弦稳态相量法精讲');
  const [uploadExt, setUploadExt] = useState<CuratedDoc['ext']>('PDF');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2300);
  };

  const allTags = useMemo(() => Array.from(new Set(docs.flatMap((d) => d.tags))), [docs]);

  const filteredDocs = useMemo(() => {
    return docs
      .filter((d) => {
        if (tab === '我上传的' && !d.sourceTab.includes('我上传的')) return false;
        if (tab === '我收藏的' && !d.bookmarked) return false;
        if (tab === '共享给我' && !d.sourceTab.includes('共享给我')) return false;
        if (folderFilter !== '全部' && d.folder !== folderFilter) return false;
        if (tagFilter !== '全部' && !d.tags.includes(tagFilter)) return false;
        if (typeFilter !== '全部' && d.ext !== typeFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          if (
            !d.title.toLowerCase().includes(q) &&
            !d.author.toLowerCase().includes(q) &&
            !d.tags.some((t) => t.toLowerCase().includes(q))
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => (sortDesc ? b.updatedOrder - a.updatedOrder : a.updatedOrder - b.updatedOrder));
  }, [docs, tab, folderFilter, tagFilter, typeFilter, search, sortDesc]);

  const activeDoc = filteredDocs.find((d) => d.id === selectedId) || filteredDocs[0] || docs[0];

  const handleToggleCheck = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleAll = () => {
    if (checkedIds.length === filteredDocs.length && filteredDocs.length > 0) {
      setCheckedIds([]);
    } else {
      setCheckedIds(filteredDocs.map((d) => d.id));
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim()) return;
    const newDoc: CuratedDoc = {
      id: `doc-${Date.now()}`,
      title: uploadTitle.trim(),
      ext: uploadExt,
      size: '2.4 MB',
      updatedLabel: '刚刚',
      updatedOrder: docs.length + 10,
      author: props.state.opsConfig.teacherName || '周明远',
      folder: folderFilter === '全部' ? '电路原理' : folderFilter,
      tags: ['新上传'],
      sourceTab: ['我上传的'],
      previewImg: `${TEACHER_ASSET_BASE}/res-preview-lab.jpg`,
      sharedClasses: ['电气2401班'],
      sharedTeachers: [],
      mountedToAI: true,
      bookmarked: false,
      summary: '教师最新上传至个人资料库的教学文件，已开启 AI 助教知识读取。',
    };
    setDocs((prev) => [newDoc, ...prev]);
    setSelectedId(newDoc.id);
    props.onUploadResource({
      id: newDoc.id,
      ownerId: LOCAL_TEACHER,
      name: newDoc.title,
      fileType: uploadExt === 'PPTX' ? 'PPT' : uploadExt === 'DOCX' ? 'DOC' : 'PDF',
      sizeLabel: newDoc.size,
      kpId: props.state.knowledgePoints[0]?.id || 'kp-thevenin',
      chapter: '第 4 章',
      source: '本校',
      uploaderName: newDoc.author,
      uploadedAt: '刚刚',
      summary: newDoc.summary,
      publishedToPlaza: false,
      mountedToAI: true,
      likes: 0,
      folder: newDoc.folder,
      tags: newDoc.tags,
      modifiedAt: Date.now(),
    });
    setUploadOpen(false);
    triggerToast(`已上传《${newDoc.title}》到资料库`);
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    if (!folders.includes(name)) {
      setFolders((prev) => [...prev, name]);
      props.onCreateFolder(name);
    }
    setNewFolderName('');
    setNewFolderOpen(false);
    triggerToast(`已新建文件夹「${name}」`);
  };

  const handleUseAIAction = (task: string) => {
    setOpenMenu(null);
    const matchingStateRes = props.state.resources.find((r) => r.mountedToAI);
    if (matchingStateRes) {
      props.onUseAI(matchingStateRes.id, `（参考资料《${activeDoc.title}》）${task}`);
    } else {
      triggerToast(`已将《${activeDoc.title}》发往 AI 助教：${task}`);
    }
  };

  return (
    <div className="h-full w-full flex flex-col relative overflow-hidden">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* TOP HEADER: 我的资源 + 上传资料 + 4 UNDERLINE TABS                 */}
      {/* ================================================================= */}
      <header className="shrink-0 px-8 xl:px-10 pt-5 border-b border-[#EFECEB] bg-[#FBF9FC]/85">
        <div className="flex items-center justify-between gap-4">
          <h1 className="teacher-editorial-serif text-[34px] xl:text-[36px] font-bold text-[#181B32] leading-none tracking-[0.02em]">
            我的资源
          </h1>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="h-[40px] px-5.5 rounded-[11px] text-white text-[14.5px] font-medium inline-flex items-center gap-1.5 shadow-[0_8px_18px_-8px_rgba(98,86,232,0.52)] hover:brightness-105 cursor-pointer transition-all"
            style={{ background: 'linear-gradient(95deg, #7A70F0 0%, #6356E4 100%)' }}
          >
            <Plus size={16} strokeWidth={2.1} />
            <span>上传资料</span>
          </button>
        </div>

        <nav className="mt-4 flex items-center gap-9" aria-label="资源分类">
          {TABS.map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setOpenMenu(null);
                }}
                className={`relative pb-3 text-[16px] cursor-pointer transition-colors whitespace-nowrap ${
                  active ? 'text-[#524AD6] font-semibold' : 'text-[#35384D] hover:text-[#181B32] font-normal'
                }`}
              >
                <span>{t}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-t-full bg-[#6659E6]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ================================================================= */}
      {/* 2-COLUMN WORKSPACE: FILE LIBRARY (Left) | INSPECTOR PANE (Right)  */}
      {/* ================================================================= */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT COLUMN: FILTERS + BREADCRUMB + FILE LIST / GRID */}
        <section className="flex-1 min-w-0 px-8 xl:px-10 pt-5 pb-5 flex flex-col overflow-hidden">
          {/* Search + 3 Outlined Filter Dropdowns */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <div className="flex-1 min-w-[200px] h-[38px] px-3.5 rounded-[9px] bg-white/95 border border-[#E4E2EC] focus-within:border-[#8D82F0] flex items-center gap-2 transition-colors">
              <Search size={15.5} strokeWidth={1.7} className="text-[#7D8094] shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索文件或标签"
                className="w-full bg-transparent text-[14px] text-[#181B32] placeholder:text-[#8E90A4] outline-none"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} className="text-[#8E90A4] cursor-pointer">
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Folder Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'folder' ? null : 'folder'))}
                className="h-[38px] px-3.5 rounded-[9px] bg-white/95 border border-[#E4E2EC] hover:border-[#CBC6E6] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{folderFilter === '全部' ? '文件夹' : folderFilter}</span>
                <ChevronDown size={14} className="text-[#7D8094]" />
              </button>
              {openMenu === 'folder' && (
                <div className="absolute right-0 mt-1.5 w-[144px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {['全部', ...folders].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        setFolderFilter(f);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        folderFilter === f ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {f === '全部' ? '全部文件夹' : f}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tag Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'tag' ? null : 'tag'))}
                className="h-[38px] px-3.5 rounded-[9px] bg-white/95 border border-[#E4E2EC] hover:border-[#CBC6E6] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{tagFilter === '全部' ? '标签' : tagFilter}</span>
                <ChevronDown size={14} className="text-[#7D8094]" />
              </button>
              {openMenu === 'tag' && (
                <div className="absolute right-0 mt-1.5 w-[140px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {['全部', ...allTags].map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => {
                        setTagFilter(tg);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        tagFilter === tg ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {tg === '全部' ? '全部标签' : tg}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Type Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'type' ? null : 'type'))}
                className="h-[38px] px-3.5 rounded-[9px] bg-white/95 border border-[#E4E2EC] hover:border-[#CBC6E6] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{typeFilter === '全部' ? '文件类型' : typeFilter}</span>
                <ChevronDown size={14} className="text-[#7D8094]" />
              </button>
              {openMenu === 'type' && (
                <div className="absolute right-0 mt-1.5 w-[132px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {['全部', 'PDF', 'PPTX', 'DOCX', 'XLSX'].map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setTypeFilter(tp);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        typeFilter === tp ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {tp === '全部' ? '全部类型' : tp}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Inline Create Folder Strip */}
          {newFolderOpen && (
            <form onSubmit={handleCreateFolderSubmit} className="mt-3 flex items-center gap-2 view-enter">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="输入新文件夹名称…"
                autoFocus
                className="flex-1 h-9 px-3 rounded-[9px] border border-[#D4D0EC] bg-white text-[13.5px] outline-none focus:border-[#6659E6]"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-[9px] bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                创建
              </button>
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="h-9 px-3 rounded-[9px] border border-[#E4E2EC] text-[13px] text-[#5C5F73] cursor-pointer"
              >
                取消
              </button>
            </form>
          )}

          {/* Path Breadcrumb + FolderPlus + List/Grid Toggle */}
          <div className="mt-4 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2 text-[14.5px]">
              <button
                type="button"
                onClick={() => setFolderFilter('全部')}
                className="text-[#524AD6] hover:underline font-medium cursor-pointer"
              >
                {tab}
              </button>
              <span className="text-[#B8B6C6]">/</span>
              <span className="font-semibold text-[#181B32]">
                {folderFilter === '全部' ? '电路原理' : folderFilter}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                title="新建文件夹"
                aria-label="新建文件夹"
                onClick={() => setNewFolderOpen((v) => !v)}
                className="w-[34px] h-[30px] rounded-[8px] flex items-center justify-center text-[#3D4054] hover:bg-[#F1EFF8] cursor-pointer transition-colors"
              >
                <FolderPlus size={18} strokeWidth={1.65} />
              </button>
              <button
                type="button"
                title="列表视图"
                aria-label="列表视图"
                onClick={() => setGridView(false)}
                className={`w-[34px] h-[30px] rounded-[8px] flex items-center justify-center cursor-pointer transition-colors ${
                  !gridView ? 'bg-[#ECEAFD] text-[#524AD6]' : 'text-[#4E5166] hover:bg-[#F1EFF8]'
                }`}
              >
                <List size={18} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                title="网格视图"
                aria-label="网格视图"
                onClick={() => setGridView(true)}
                className={`w-[34px] h-[30px] rounded-[8px] flex items-center justify-center cursor-pointer transition-colors ${
                  gridView ? 'bg-[#ECEAFD] text-[#524AD6]' : 'text-[#4E5166] hover:bg-[#F1EFF8]'
                }`}
              >
                <Grid2X2 size={17} strokeWidth={1.65} />
              </button>
            </div>
          </div>

          {/* File List OR Grid */}
          {!gridView ? (
            <div className="mt-3.5 flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Table Header */}
              <div className="px-3.5 pb-2.5 border-b border-[#EFECEB] flex items-center justify-between text-[13.5px] font-semibold text-[#22253A] shrink-0">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    aria-label="全选文件"
                    onClick={handleToggleAll}
                    className={`w-[15px] h-[15px] rounded-[4px] border flex items-center justify-center cursor-pointer ${
                      checkedIds.length > 0 && checkedIds.length === filteredDocs.length
                        ? 'bg-[#6659E6] border-[#6659E6] text-white'
                        : 'border-[#B8B6C6] bg-white'
                    }`}
                  >
                    {checkedIds.length > 0 && checkedIds.length === filteredDocs.length && (
                      <span className="w-2 h-2 bg-white rounded-[1px]" />
                    )}
                  </button>
                  <span>名称</span>
                </div>

                <button
                  type="button"
                  onClick={() => setSortDesc((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#22253A] hover:text-[#524AD6] cursor-pointer"
                >
                  <span>更新时间</span>
                  {sortDesc ? <ArrowDown size={13.5} /> : <ArrowUp size={13.5} />}
                </button>
              </div>

              {/* Scrollable Rows */}
              <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-[#F2F0F6] pt-1">
                {filteredDocs.map((doc) => {
                  const selected = doc.id === activeDoc.id;
                  const isChecked = checkedIds.includes(doc.id);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedId(doc.id)}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#EFEBFB] rounded-[11px] border-b-transparent'
                          : 'hover:bg-white/75 rounded-[11px]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          type="button"
                          aria-label={`勾选 ${doc.title}`}
                          onClick={(e) => handleToggleCheck(doc.id, e)}
                          className={`w-[15px] h-[15px] rounded-[4px] border shrink-0 flex items-center justify-center cursor-pointer ${
                            isChecked ? 'bg-[#6659E6] border-[#6659E6] text-white' : 'border-[#B8B6C6] bg-white/80'
                          }`}
                        >
                          {isChecked && <span className="w-2 h-2 bg-white rounded-[1px]" />}
                        </button>

                        <FileBadge ext={doc.ext} />

                        <div className="min-w-0 leading-tight">
                          <div className="text-[15.5px] font-semibold text-[#181B32] truncate">{doc.title}</div>
                          <div className="text-[12.5px] text-[#7D8094] mt-1 tabular-nums">
                            {doc.ext} · {doc.size}
                          </div>
                        </div>
                      </div>

                      <span className="text-[14px] text-[#55586E] tabular-nums shrink-0">{doc.updatedLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-4 flex-1 overflow-y-auto no-scrollbar grid grid-cols-2 xl:grid-cols-3 gap-4 pb-2 content-start">
              {filteredDocs.map((doc) => {
                const selected = doc.id === activeDoc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedId(doc.id)}
                    className={`p-3 rounded-[14px] border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#EFEBFB] border-[#B6AEF4] shadow-xs'
                        : 'bg-white/90 border-[#EFECEB] hover:border-[#D4D0EA]'
                    }`}
                  >
                    <img
                      src={doc.previewImg}
                      alt={doc.title}
                      className="w-full h-[96px] rounded-[9px] object-cover mb-2.5"
                    />
                    <div className="flex items-center gap-2">
                      <FileBadge ext={doc.ext} />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#181B32] truncate">{doc.title}</div>
                        <div className="text-[11.5px] text-[#7D8094] mt-0.5 tabular-nums">{doc.updatedLabel}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT INSPECTOR PANE: FILE PREVIEW + SHARING + AI ASSISTANT */}
        {activeDoc && (
          <aside className="w-[372px] xl:w-[404px] shrink-0 border-l border-[#EFECEB] px-7 pt-5 pb-6 flex flex-col overflow-y-auto no-scrollbar">
            <div className="text-[13.5px] text-[#66697E]">文件预览</div>
            <h2 className="text-[21px] xl:text-[22px] font-bold text-[#181B32] mt-1.5 leading-snug">
              {activeDoc.title}
            </h2>
            <div className="text-[13.5px] text-[#7D8094] mt-1 tabular-nums">
              {activeDoc.ext} · {activeDoc.size} · {activeDoc.author}
            </div>

            {/* Crisp Lab Preview Thumbnail */}
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              className="mt-4 w-full h-[208px] xl:h-[220px] rounded-[13px] overflow-hidden shadow-[0_10px_24px_-14px_rgba(38,40,84,0.22)] cursor-pointer group shrink-0"
            >
              <img
                src={activeDoc.previewImg}
                alt={activeDoc.title}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300 select-none"
                draggable={false}
              />
            </button>

            {/* 4 Minimalist Violet Action Links */}
            <div className="mt-4 pb-4.5 border-b border-[#EFECEB] flex items-center gap-6 text-[14.5px] font-medium text-[#524AD6]">
              <button
                type="button"
                onClick={() => setViewerOpen(true)}
                className="inline-flex items-center gap-0.5 hover:text-[#3A33B6] cursor-pointer"
              >
                <span>打开文件</span>
                <ArrowUpRight size={15} strokeWidth={1.85} />
              </button>
              <button
                type="button"
                onClick={() => triggerToast(`正在下载《${activeDoc.title}.${activeDoc.ext.toLowerCase()}》`)}
                className="hover:text-[#3A33B6] cursor-pointer"
              >
                下载
              </button>
              <button
                type="button"
                onClick={() => {
                  setDocs((prev) =>
                    prev.map((d) => (d.id === activeDoc.id ? { ...d, bookmarked: !d.bookmarked } : d))
                  );
                  triggerToast(activeDoc.bookmarked ? '已取消收藏' : `已收藏《${activeDoc.title}》`);
                }}
                className="hover:text-[#3A33B6] cursor-pointer"
              >
                {activeDoc.bookmarked ? '已收藏' : '收藏'}
              </button>
              <button
                type="button"
                onClick={() => triggerToast(`文件位于：资料库 / ${activeDoc.folder}`)}
                className="hover:text-[#3A33B6] cursor-pointer"
              >
                更多
              </button>
            </div>

            {/* 共享管理 */}
            <div className="py-4.5 border-b border-[#EFECEB]">
              <h3 className="text-[15.5px] font-bold text-[#181B32]">共享管理</h3>
              <div className="mt-3 flex items-center justify-between gap-2 text-[14px]">
                <span className="inline-flex items-center gap-2 text-[#4C4F64]">
                  <span className="w-[8px] h-[8px] rounded-full bg-[#EEA054] shrink-0" />
                  <span>
                    已共享给 {activeDoc.sharedClasses.length} 个班级、{activeDoc.sharedTeachers.length} 位教师
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="text-[#524AD6] hover:text-[#3A33B6] font-medium inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <span>管理共享</span>
                  <ChevronRight size={14.5} strokeWidth={1.8} />
                </button>
              </div>
            </div>

            {/* AI 助教 */}
            <div className="pt-4.5">
              <h3 className="text-[15.5px] font-bold text-[#181B32]">AI 助教</h3>

              <div className="mt-3.5 flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={activeDoc.mountedToAI}
                  onClick={() => {
                    const next = !activeDoc.mountedToAI;
                    setDocs((prev) => prev.map((d) => (d.id === activeDoc.id ? { ...d, mountedToAI: next } : d)));
                    triggerToast(next ? '已允许 AI 助教读取此资料' : '已暂停 AI 助教读取此资料');
                  }}
                  className={`relative w-[44px] h-[24px] rounded-full transition-colors cursor-pointer shrink-0 ${
                    activeDoc.mountedToAI ? 'bg-[#6659E6]' : 'bg-[#D8D6E4]'
                  }`}
                >
                  <span
                    className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white shadow-xs transition-all ${
                      activeDoc.mountedToAI ? 'left-[23px]' : 'left-[3px]'
                    }`}
                  />
                </button>
                <span className="text-[14.5px] text-[#22253A]">允许 AI 助教读取此资料</span>
              </div>

              <div className="mt-4 relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'use_ai' ? null : 'use_ai'))}
                  className="text-[14.5px] font-medium text-[#524AD6] hover:text-[#3A33B6] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>使用此材料</span>
                  <ChevronDown
                    size={15}
                    className={`transition-transform ${openMenu === 'use_ai' ? 'rotate-180' : ''}`}
                  />
                </button>

                {openMenu === 'use_ai' && (
                  <div className="mt-2 surface-elevated p-1.5 space-y-0.5 text-[13px] view-enter">
                    {['生成 3 道随堂微测题', '提炼本节教学重难点', '起草学生实验预习清单'].map((task) => (
                      <button
                        key={task}
                        type="button"
                        onClick={() => handleUseAIAction(task)}
                        className="w-full px-3 py-2 rounded-[9px] text-left text-[#262940] hover:bg-[#F3F1FC] hover:text-[#524AD6] flex items-center gap-2 cursor-pointer"
                      >
                        <Sparkles size={13.5} className="text-[#6659E6]" />
                        <span>{task}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Upload Material Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setUploadOpen(false)}
        >
          <form
            onSubmit={handleUploadSubmit}
            className="surface-elevated view-enter w-full max-w-[440px] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">上传教学资料</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#52556B]">文件名称</label>
              <input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#52556B]">文件格式</label>
              <div className="grid grid-cols-4 gap-2">
                {(['PDF', 'PPTX', 'DOCX', 'XLSX'] as const).map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => setUploadExt(ext)}
                    className={`h-9 rounded-[9px] text-[13px] font-medium cursor-pointer ${
                      uploadExt === ext
                        ? 'bg-[#EFEDFB] text-[#524AD6] border border-[#9E95F0]'
                        : 'bg-[#F6F5FA] text-[#5C5F73]'
                    }`}
                  >
                    {ext}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="h-9 px-4 rounded-full border border-[#E4E2EC] text-[13px] text-[#4E5166] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                确认上传
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Grants Modal */}
      {shareModalOpen && activeDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div className="surface-elevated view-enter w-full max-w-[440px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">共享管理 · {activeDoc.title}</h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2.5 text-[14px]">
              <div className="text-[12.5px] font-medium text-[#75788C]">同步共享到班级资料库</div>
              {['电气2401班', '自动化2402班', '测控2401班'].map((cls) => {
                const on = activeDoc.sharedClasses.includes(cls);
                return (
                  <label key={cls} className="flex items-center justify-between p-2.5 rounded-[10px] bg-[#F7F6FB] cursor-pointer">
                    <span className="text-[#1D2035] font-medium">{cls}</span>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setDocs((prev) =>
                          prev.map((d) =>
                            d.id === activeDoc.id
                              ? {
                                  ...d,
                                  sharedClasses: on
                                    ? d.sharedClasses.filter((x) => x !== cls)
                                    : [...d.sharedClasses, cls],
                                }
                              : d
                          )
                        )
                      }
                      className="accent-[#6659E6] w-4 h-4"
                    />
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setShareModalOpen(false);
                  triggerToast('已更新资料共享权限');
                }}
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                保存共享设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      {viewerOpen && activeDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setViewerOpen(false)}
        >
          <div className="surface-elevated view-enter w-full max-w-[560px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="text-[18px] font-bold text-[#181B32]">{activeDoc.title}</h3>
                <div className="text-[12.5px] text-[#7D8094] mt-0.5">
                  {activeDoc.ext} · {activeDoc.size} · {activeDoc.author} · {activeDoc.updatedLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewerOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <img src={activeDoc.previewImg} alt={activeDoc.title} className="w-full h-[240px] rounded-[12px] object-cover" />
            <p className="text-[14.5px] text-[#35384D] leading-relaxed">{activeDoc.summary}</p>
          </div>
        </div>
      )}
    </div>
  );
}
