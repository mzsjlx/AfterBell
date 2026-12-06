import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, Folder, Megaphone, Pin, Search, UploadCloud, X } from 'lucide-react';
import { TEACHER_ASSET_BASE, TheveninLabGuideSchematic } from './TeacherEditorialAssets';

type FolderKey = 'all' | 'slides' | 'lab' | 'shared';

interface ClassMaterialCard {
  id: string;
  folder: Exclude<FolderKey, 'all'>;
  scope: 'class' | 'shared';
  title: string;
  chapter: string;
  filename: string;
  ext: 'PPTX' | 'PDF' | 'XLSX';
  kind: 'pptx' | 'pdf' | 'xlsx';
  summary: string;
}

const INITIAL_CLASS_MATERIALS: ClassMaterialCard[] = [
  {
    id: 'cm-1',
    folder: 'slides',
    scope: 'class',
    title: '等效电路课件',
    chapter: '第四章 · 等效电路',
    filename: '等效电路课件.pptx',
    ext: 'PPTX',
    kind: 'pptx',
    summary: '涵盖单口网络戴维南与诺顿等效定理推导、含受控源外加测试电源法例题与波形验证。',
  },
  {
    id: 'cm-2',
    folder: 'lab',
    scope: 'class',
    title: '戴维南实验指导',
    chapter: '第四章 · 等效电路',
    filename: '戴维南实验指导.pdf',
    ext: 'PDF',
    kind: 'pdf',
    summary: '实验台连线安全规范、开路电压与短路电流测量步骤及误差来源分析。',
  },
  {
    id: 'cm-3',
    folder: 'shared',
    scope: 'class',
    title: '实验记录模板',
    chapter: '第四章 · 等效电路',
    filename: '实验记录模板.xlsx',
    ext: 'XLSX',
    kind: 'xlsx',
    summary: '标准化 U(V) / I(mA) / R(Ω) 三组实验采样表格，支持自动拟合内阻曲线。',
  },
];

const CHAPTER_OPTIONS = ['第四章 · 等效电路', '第三章 · 节点电压与网孔法', '第六章 · 一阶暂态分析'];

const EXT_STYLE: Record<'PPTX' | 'PDF' | 'XLSX', { bg: string; label: string }> = {
  PPTX: { bg: '#EB8C44', label: 'PPTX' },
  PDF: { bg: '#E26158', label: 'PDF' },
  XLSX: { bg: '#55A868', label: 'XLSX' },
};

export const ClassMaterialsTab: React.FC = () => {
  const [materials, setMaterials] = useState<ClassMaterialCard[]>(INITIAL_CLASS_MATERIALS);
  const [folder, setFolder] = useState<FolderKey>('all');
  const [chapter, setChapter] = useState(CHAPTER_OPTIONS[0]);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'class' | 'shared'>('class');
  const [pinnedNotice, setPinnedNotice] = useState('实验预习要求已更新');
  const [noticeModal, setNoticeModal] = useState<'view' | 'edit' | null>(null);
  const [noticeDraft, setNoticeDraft] = useState('请同学们在周四实验课前完成《戴维南实验指导.pdf》预习并下载记录模板。');
  const [previewDoc, setPreviewDoc] = useState<ClassMaterialCard | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadName, setUploadName] = useState('戴维南对照巩固讲义');
  const [toast, setToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const visibleMaterials = useMemo(() => {
    return materials.filter((m) => {
      if (folder !== 'all' && m.folder !== folder) return false;
      if (scope === 'shared' && m.folder !== 'shared' && m.scope !== 'shared') return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!m.title.toLowerCase().includes(q) && !m.filename.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [materials, folder, scope, search]);

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadName.trim()) return;
    const item: ClassMaterialCard = {
      id: `cm-${Date.now()}`,
      folder: 'slides',
      scope: 'class',
      title: uploadName.trim(),
      chapter,
      filename: `${uploadName.trim()}.pdf`,
      ext: 'PDF',
      kind: 'pdf',
      summary: '教师最新上传至本班资料库的讲义文件，已同步推送至学生端课程资料。',
    };
    setMaterials((prev) => [item, ...prev]);
    setUploadOpen(false);
    triggerToast(`已上传《${item.filename}》至电气2401班`);
  };

  return (
    <div className="flex flex-col min-h-full relative">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* HERO BAND: 班级资料 + UPLOAD/NOTICE CTAS + FIRST TEACHING BUILDING */}
      {/* ================================================================= */}
      <section className="relative min-h-[164px] xl:min-h-[178px] w-full flex items-center overflow-hidden">
        <div className="pointer-events-none select-none absolute right-0 top-0 bottom-0 w-[56%] xl:w-[58%] max-w-[740px] overflow-hidden">
          <img
            src={`${TEACHER_ASSET_BASE}/hero-campus-tall.png`}
            alt="第一教学楼"
            className="w-full h-full object-cover object-left select-none"
            draggable={false}
          />
        </div>

        <div className="relative z-10 pl-8 xl:pl-10 py-5">
          <h1 className="teacher-editorial-serif text-[40px] xl:text-[44px] font-bold text-[#181B32] leading-[1.08] tracking-[0.02em]">
            班级资料
          </h1>
          <div
            aria-hidden="true"
            className="mt-2.5 w-[52px] h-[2.5px] rounded-full"
            style={{
              background: 'linear-gradient(90deg, #F3B87B 0%, #DBB2D9 52%, #8C94F4 100%)',
            }}
          />

          <div className="mt-5 flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="h-[38px] px-5 rounded-full text-white text-[14.5px] font-medium inline-flex items-center gap-2 shadow-[0_8px_18px_-8px_rgba(102,90,230,0.52)] hover:brightness-105 cursor-pointer transition-all"
              style={{ background: 'linear-gradient(95deg, #A39DF6 0%, #6A5DE6 100%)' }}
            >
              <UploadCloud size={17} strokeWidth={1.8} />
              <span>上传资料</span>
            </button>
            <button
              type="button"
              onClick={() => setNoticeModal('edit')}
              className="h-[38px] px-5 rounded-full bg-[#FDEBD6] hover:bg-[#FCE2C4] text-[#2F2722] text-[14.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Megaphone size={16.5} strokeWidth={1.7} />
              <span>发布通知</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* PINNED NOTICE RIBBON                                              */}
      {/* ================================================================= */}
      <div className="px-8 xl:px-10 pt-1 pb-5">
        <div
          className="h-[44px] px-4 rounded-[12px] border border-[#F3E6D8] flex items-center justify-between gap-4"
          style={{
            background: 'linear-gradient(90deg, #FBF1E6 0%, #FBF5EE 70%, #F7F4FB 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Pin size={15.5} strokeWidth={1.7} className="text-[#8E6C4D] shrink-0" />
            <span className="px-2.5 py-0.5 rounded-[7px] bg-[#F8E2C7] text-[#352A21] text-[13.5px] font-semibold shrink-0">
              置顶通知
            </span>
            <span aria-hidden="true" className="w-px h-4 bg-[#E4D5C4] shrink-0" />
            <span className="text-[14.5px] text-[#323446] truncate">{pinnedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeModal('view')}
            className="text-[14.5px] font-medium text-[#524AD6] hover:text-[#3A33B6] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            <span>查看</span>
            <ArrowUpRight size={15} strokeWidth={1.85} />
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MAIN LIBRARY SPLIT: FOLDER TREE + CHAPTER DOCUMENT COVER CARDS     */}
      {/* ================================================================= */}
      <section className="flex-1 px-8 xl:px-10 pb-5 flex gap-6 items-stretch">
        {/* Left Folder Tree */}
        <aside className="w-[144px] shrink-0 space-y-1.5 pt-1">
          {(
            [
              { key: 'all', label: '全部文件' },
              { key: 'slides', label: '课程课件' },
              { key: 'lab', label: '实验指导' },
              { key: 'shared', label: '共享资源' },
            ] as const
          ).map((f) => {
            const active = folder === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFolder(f.key)}
                className={`relative w-full h-[40px] px-3 rounded-[10px] flex items-center gap-2.5 text-[14.5px] cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EFEDFB] text-[#1D2035] font-semibold'
                    : 'text-[#3F4258] hover:bg-[#F5F3FA]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-[6px] bottom-[6px] w-[3.5px] rounded-r-full bg-[#6659E6]"
                  />
                )}
                <Folder size={17} strokeWidth={active ? 1.85 : 1.55} className={active ? 'text-[#5B4EE0]' : 'text-[#5D6076]'} />
                <span>{f.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Right File Showcase Area */}
        <div className="flex-1 min-w-0 border-l border-[#EFECEB] pl-7 flex flex-col">
          {/* Chapter Dropdown + Search Pill */}
          <div className="flex items-center justify-between gap-4">
            <div className="relative">
              <button
                type="button"
                onClick={() => setChapterOpen((v) => !v)}
                className="teacher-editorial-serif text-[23px] xl:text-[24px] font-bold text-[#181B32] inline-flex items-center gap-2 cursor-pointer hover:text-[#5B4EE0] transition-colors"
              >
                <span>{chapter}</span>
                <ChevronDown size={18} className="text-[#5C5F73]" />
              </button>
              {chapterOpen && (
                <div className="absolute left-0 mt-1.5 w-[230px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13.5px]">
                  {CHAPTER_OPTIONS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setChapter(ch);
                        setChapterOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-[9px] text-left cursor-pointer ${
                        chapter === ch ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-[238px] h-[36px] px-3.5 rounded-full bg-white/90 border border-[#E5E3EE] flex items-center gap-2">
              <Search size={15} className="text-[#787B90] shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索班级文件"
                className="w-full bg-transparent text-[13.5px] text-[#1A1D32] placeholder:text-[#8E90A4] outline-none"
              />
            </div>
          </div>

          {/* 3 Magazine-Style Page-Curl Document Preview Cards */}
          <div className="mt-5 grid grid-cols-3 gap-5">
            {visibleMaterials.slice(0, 3).map((doc) => {
              const badge = EXT_STYLE[doc.ext];
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setPreviewDoc(doc)}
                  className="group text-left flex flex-col cursor-pointer"
                >
                  {/* Warm Editorial Paper Cover with 3D Lilac Page Curl */}
                  <div
                    className="w-full aspect-[0.94/1] rounded-[16px] relative overflow-hidden border border-white shadow-[0_10px_28px_-16px_rgba(44,46,88,0.18)] group-hover:-translate-y-1 transition-transform flex flex-col"
                    style={{
                      background: 'linear-gradient(155deg, #FAF4EE 0%, #F7F1EB 55%, #F2ECF5 100%)',
                    }}
                  >
                    {/* Card Header Typography */}
                    <div className="relative z-10 px-4 pt-5">
                      <div className="teacher-editorial-serif text-[19px] xl:text-[21px] font-bold text-[#181B32] leading-tight">
                        {doc.title}
                      </div>
                      <div className="text-[12.5px] text-[#5D6076] mt-1">{doc.chapter}</div>
                      <div
                        aria-hidden="true"
                        className="mt-1.5 w-[34px] h-[2px] rounded-full"
                        style={{
                          background: 'linear-gradient(90deg, #F3B87B 0%, #8C94F4 100%)',
                        }}
                      />
                    </div>

                    {/* Variant Cover Artwork */}
                    {doc.kind === 'pptx' && (
                      <img
                        src={`${TEACHER_ASSET_BASE}/doc-pptx-photo.png`}
                        alt={doc.title}
                        className="pointer-events-none select-none absolute inset-x-0 bottom-0 w-full h-[64%] object-cover object-bottom"
                        draggable={false}
                      />
                    )}

                    {doc.kind === 'pdf' && (
                      <>
                        <div className="flex-1 flex items-center justify-center px-2.5 pb-6 pt-2">
                          <TheveninLabGuideSchematic className="w-full h-[116px]" />
                        </div>
                        <img
                          src={`${TEACHER_ASSET_BASE}/doc-page-curl.png`}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none select-none absolute right-0 bottom-0 w-[64px] h-[58px] object-contain"
                          draggable={false}
                        />
                      </>
                    )}

                    {doc.kind === 'xlsx' && (
                      <>
                        <div className="flex-1 flex items-center justify-center px-3.5 pb-7 pt-2">
                          <div className="w-full rounded-[6px] overflow-hidden border border-[#DCDAE8] bg-white/90 text-[10px] text-[#2F3248] shadow-2xs">
                            <div className="grid grid-cols-4 bg-[#DEDBF9] text-[#282B48] font-semibold text-center leading-tight py-1.5 px-0.5">
                              <span>实验序号</span>
                              <span>
                                测量值
                                <br />
                                <i>U</i> (V)
                              </span>
                              <span>
                                测量值
                                <br />
                                <i>I</i> (mA)
                              </span>
                              <span>
                                计算值
                                <br />
                                <i>R</i> (Ω)
                              </span>
                            </div>
                            {[1, 2, 3].map((row) => (
                              <div
                                key={row}
                                className="grid grid-cols-4 border-t border-[#E6E4F0] text-center h-[24px] items-center tabular-nums"
                              >
                                <span className="border-r border-[#ECEAF4] h-full flex items-center justify-center">{row}</span>
                                <span className="border-r border-[#ECEAF4] h-full" />
                                <span className="border-r border-[#ECEAF4] h-full" />
                                <span className="h-full" />
                              </div>
                            ))}
                          </div>
                        </div>
                        <img
                          src={`${TEACHER_ASSET_BASE}/doc-page-curl.png`}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none select-none absolute right-0 bottom-0 w-[64px] h-[58px] object-contain"
                          draggable={false}
                        />
                      </>
                    )}
                  </div>

                  {/* Crisp File Type Badge + Filename */}
                  <div className="mt-3 flex items-center gap-2.5 px-0.5">
                    <span
                      className="inline-flex items-center justify-center w-[28px] h-[30px] rounded-[6px] text-white text-[8.5px] font-bold tracking-tight shrink-0 shadow-xs"
                      style={{ backgroundColor: badge.bg }}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[14.5px] font-medium text-[#20233A] group-hover:text-[#5B4EE0] truncate transition-colors">
                      {doc.filename}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Scope Radio Row Aligned Cleanly with Left Margin */}
      <div className="px-8 xl:px-10 pb-5 pt-2 flex items-center gap-5 text-[14px] text-[#4C4F64]">
        <span>显示范围：</span>
        <button
          type="button"
          onClick={() => setScope('class')}
          className="inline-flex items-center gap-2 cursor-pointer"
        >
          <span
            className={`w-[16px] h-[16px] rounded-full border-[1.6px] flex items-center justify-center ${
              scope === 'class' ? 'border-[#6659E6]' : 'border-[#B5B3C4]'
            }`}
          >
            {scope === 'class' && <span className="w-[8px] h-[8px] rounded-full bg-[#6659E6]" />}
          </span>
          <span className={scope === 'class' ? 'text-[#1A1D32] font-medium' : ''}>仅本班</span>
        </button>
        <button
          type="button"
          onClick={() => setScope('shared')}
          className="inline-flex items-center gap-2 cursor-pointer"
        >
          <span
            className={`w-[16px] h-[16px] rounded-full border-[1.6px] flex items-center justify-center ${
              scope === 'shared' ? 'border-[#6659E6]' : 'border-[#B5B3C4]'
            }`}
          >
            {scope === 'shared' && <span className="w-[8px] h-[8px] rounded-full bg-[#6659E6]" />}
          </span>
          <span className={scope === 'shared' ? 'text-[#1A1D32] font-medium' : ''}>分享文件</span>
        </button>
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div className="surface-elevated view-enter w-full max-w-[460px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">{previewDoc.filename}</h3>
                <p className="text-[12.5px] text-[#787B90] mt-0.5">{previewDoc.chapter} · 已同步至电气2401班学生端</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-[14px] text-[#4C4F64] leading-relaxed">{previewDoc.summary}</p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  triggerToast(`已推送《${previewDoc.filename}》下载链接给本班同学`);
                  setPreviewDoc(null);
                }}
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                推送提醒到学生端
              </button>
            </div>
          </div>
        </div>
      )}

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
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">上传班级资料</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#52556B]">资料标题</label>
              <input
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
              />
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

      {/* Notice View / Edit Modal */}
      {noticeModal && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setNoticeModal(null)}
        >
          <div className="surface-elevated view-enter w-full max-w-[460px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">
                {noticeModal === 'edit' ? '发布班级置顶通知' : '置顶通知详情'}
              </h3>
              <button
                type="button"
                onClick={() => setNoticeModal(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {noticeModal === 'edit' ? (
              <div className="space-y-3">
                <input
                  value={pinnedNotice}
                  onChange={(e) => setPinnedNotice(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
                  placeholder="通知标题"
                />
                <textarea
                  rows={3}
                  value={noticeDraft}
                  onChange={(e) => setNoticeDraft(e.target.value)}
                  className="w-full p-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[13.5px] outline-none focus:border-[#6659E6]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setNoticeModal(null);
                      triggerToast('已更新并置顶班级通知');
                    }}
                    className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
                  >
                    发布并置顶
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-[14px] text-[#4C4F64]">
                <div className="font-semibold text-[#181B32]">{pinnedNotice}</div>
                <p className="leading-relaxed">{noticeDraft}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
