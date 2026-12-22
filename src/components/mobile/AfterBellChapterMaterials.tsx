import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ResourceFile } from '../../types';
import { BunnyIcon } from '../assistant/Bunny';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { SoftInfoIcon, SoftPlusIcon, SoftQuizPenIcon } from './MuseIcons';
import { AfterBellEmptyState, SPRING_SNAPPY } from './AfterBellMotionUI';

const FILE_DATES = ['2026-12-20', '2026-12-19', '2026-12-18', '2026-12-17', '2026-12-16', '2026-12-14', '2026-12-12'];

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

function extractLessonCode(text: string): { code: string; caption: string } {
  const m = text.match(/(\d+)/);
  if (m) {
    const num = m[1].padStart(2, '0');
    return { code: num, caption: text.includes('讲') ? '课次' : '章节' };
  }
  const cnMap: Record<string, string> = {
    一: '01',
    二: '02',
    三: '03',
    四: '04',
    五: '05',
    六: '06',
    七: '07',
    八: '08',
    九: '09',
  };
  for (const [k, v] of Object.entries(cnMap)) {
    if (text.includes(k)) return { code: v, caption: '课次' };
  }
  return { code: '综', caption: '专题' };
}

export interface ChapterMaterialsProps {
  resources: ResourceFile[];
  mode: 'chapter' | 'bento';
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  role: 'teacher' | 'student';
  onQuiz?: (res: ResourceFile) => void;
  onAskBunny: (res: ResourceFile) => void;
  onOpenInfo?: (res: ResourceFile) => void;
  onToggleMountAI?: (res: ResourceFile) => void;
  onUploadForLesson?: (lessonTitle: string, chapter: string) => void;
}

/**
 * 按「每节课 / 章节」组织的双视图资料流：
 * 1. chapter 模式（左窄轨课次数字吸顶 + 右侧每节课标题与课件细线流）
 * 2. bento 模式（双列展格，轻点原位撑开）
 */
export const AfterBellChapterMaterials: React.FC<ChapterMaterialsProps> = ({
  resources,
  mode,
  selectedId,
  onSelect,
  role,
  onQuiz,
  onAskBunny,
  onOpenInfo,
  onToggleMountAI,
  onUploadForLesson,
}) => {
  const lessonGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        code: string;
        caption: string;
        lessonHeading: string;
        chapter: string;
        items: { res: ResourceFile; idx: number }[];
      }
    >();
    resources.forEach((res, idx) => {
      const heading = res.lessonTitle || res.chapter || '课程资料';
      const { code, caption } = extractLessonCode(heading);
      const groupKey = `${code}-${heading}`;
      const existing = map.get(groupKey);
      if (existing) {
        existing.items.push({ res, idx });
      } else {
        map.set(groupKey, {
          key: groupKey,
          code,
          caption,
          lessonHeading: heading,
          chapter: res.chapter || '第 6 章',
          items: [{ res, idx }],
        });
      }
    });
    return Array.from(map.values());
  }, [resources]);

  if (resources.length === 0) {
    return (
      <div className="py-10 px-4">
        <AfterBellEmptyState
          title={role === 'teacher' ? '暂未上传课程资料' : '老师暂未上传本课程资料'}
          subtitle={
            role === 'teacher'
              ? '点击右上角「上传资料」可按每节课上传课件并同步至学生端'
              : '老师在课堂或班级中上传课件后，将按每节课实时同步至此'
          }
          pose="calm"
          actionLabel={role === 'teacher' && onUploadForLesson ? '上传课程资料' : undefined}
          onAction={
            role === 'teacher' && onUploadForLesson
              ? () => onUploadForLesson('第 6 讲 · 正弦稳态分析', '第 6 章')
              : undefined
          }
        />
      </div>
    );
  }

  if (mode === 'bento') {
    return (
      <div className="grid grid-cols-2 gap-3 px-4 pt-2 pb-24">
        {resources.map((res, idx) => {
          const expanded = selectedId === res.id;
          return (
            <motion.div
              key={res.id}
              layout
              transition={SPRING_SNAPPY}
              className={expanded ? 'col-span-2' : 'col-span-1'}
            >
              <div
                onClick={() => onSelect(expanded ? null : res.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(expanded ? null : res.id);
                  }
                }}
                className={`w-full rounded-[22px] p-4 text-left border transition-colors cursor-pointer ${
                  expanded
                    ? 'bg-gradient-to-br from-[#fff6dd] via-white to-[#fbf6f2] border-[#efd29f] shadow-[0_14px_30px_-20px_rgba(74,54,150,0.25)]'
                    : 'bg-white border-[#eeeae4] hover:border-[#f5d9a3] shadow-[0_8px_20px_-18px_rgba(48,36,92,0.14)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <MuseFileTypeIcon fileType={res.fileType} size={expanded ? 38 : 34} />
                  <span className="h-5.5 px-2 rounded-full bg-[#eaf3ff] text-[10.5px] font-semibold text-[#456182] inline-flex items-center truncate max-w-[96px]">
                    {res.chapter}
                  </span>
                </div>

                <div
                  className={`mt-3 font-semibold text-[#362d27] leading-[1.4] ${
                    expanded ? 'text-[16.5px]' : 'text-[14px] line-clamp-2'
                  }`}
                >
                  {res.name}
                </div>

                {res.lessonTitle && (
                  <div className="mt-1 text-[11.5px] text-[#776d65] truncate">{res.lessonTitle}</div>
                )}

                <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-[#8d8898] tabular-nums">
                  <span>
                    {getDisplayExt(res.fileType)} · {compactSize(res.sizeLabel)}
                  </span>
                  <span>{res.uploadedAt === '刚刚' ? '刚刚' : FILE_DATES[idx] || res.uploadedAt}</span>
                </div>

                {expanded && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3.5 pt-3.5 border-t border-[#ece5da] space-y-3"
                  >
                    {res.summary && (
                      <p className="text-[13.5px] text-[#61564e] leading-[1.6]">{res.summary}</p>
                    )}

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        {role === 'teacher' && onQuiz && (
                          <button
                            type="button"
                            onClick={() => onQuiz(res)}
                            className="h-8.5 px-3.5 rounded-full bg-[#493c32] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <SoftQuizPenIcon size={15} />
                            <span>AI 出题</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAskBunny(res)}
                          className="h-8.5 px-3.5 rounded-full bg-[#fff0d2] text-[#8b561f] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BunnyIcon size={16} strokeWidth={2} />
                          <span>问小铃</span>
                        </button>
                      </div>

                      {role === 'teacher' && onToggleMountAI && (
                        <button
                          type="button"
                          onClick={() => onToggleMountAI(res)}
                          className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer ${
                            res.mountedToAI
                              ? 'bg-[#fef0d1] text-[#456182]'
                              : 'bg-[#f3f2f6] text-[#746f82]'
                          }`}
                        >
                          {res.mountedToAI ? '已入知识库' : '入知识库'}
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    );
  }

  /* 默认：左窄轨课次数字吸顶 + 右侧每节课课程资料流 */
  return (
    <div className="px-3 pb-24 divide-y divide-[#efedf4]">
      {lessonGroups.map((group) => (
        <section
          key={group.key}
          className="grid grid-cols-[52px_minmax(0,1fr)] gap-2 py-3.5 first:pt-1.5"
        >
          <div className="relative">
            <div className="sticky top-2 pt-1 pl-1.5 flex flex-col items-start">
              <span
                className="text-[25px] font-bold tracking-tighter leading-none bg-clip-text text-transparent tabular-nums"
                style={{
                  backgroundImage: 'linear-gradient(145deg, #1f1b2d 0%, #456182 100%)',
                }}
              >
                {group.code}
              </span>
              <span className="mt-1 text-[10.5px] font-medium text-[#958fa3] tracking-wide">
                {group.caption}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="px-3 pb-1 flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[#5b556b] truncate">
                {group.lessonHeading}
              </span>
              {role === 'teacher' && onUploadForLesson && (
                <button
                  type="button"
                  onClick={() => onUploadForLesson(group.lessonHeading, group.chapter)}
                  className="text-[11.5px] font-semibold text-[#456182] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <SoftPlusIcon size={12} />
                  <span>上传本讲</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#f1eff5]">
              {group.items.map(({ res, idx }) => {
                const selected = selectedId === res.id;
                return (
                  <div key={res.id} className="py-1">
                    <button
                      type="button"
                      data-selected={selected}
                      onClick={() => onSelect(selected ? null : res.id)}
                      className={`w-full rounded-[16px] px-3 py-2.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#f2eefb]' : 'hover:bg-[#f7f6fa]'
                      }`}
                    >
                      <div className="pt-0.5 shrink-0">
                        <MuseFileTypeIcon fileType={res.fileType} size={33} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-[#362d27] leading-[1.38] line-clamp-2">
                          {res.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-[#8d8898] tabular-nums">
                          <span>
                            {getDisplayExt(res.fileType)} · {compactSize(res.sizeLabel)}
                          </span>
                          <span>
                            {res.uploadedAt === '刚刚' ? '刚刚' : FILE_DATES[idx] || res.uploadedAt}
                          </span>
                        </div>
                      </div>
                      {onOpenInfo && (
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label="资料详情"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInfo(res);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              onOpenInfo(res);
                            }
                          }}
                          className="p-1 text-[#8d8898] hover:text-[#362d27]"
                        >
                          <SoftInfoIcon size={17} />
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
};
