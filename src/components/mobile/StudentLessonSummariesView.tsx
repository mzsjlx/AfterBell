import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  LessonRecapRecord,
  ResourceFile,
  StudentProfile,
  TaskPackage,
} from '../../types';
import { BunnyIcon } from '../assistant/Bunny';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftCheckIcon,
  SoftChevronIcon,
  SoftFolderIcon,
  SoftTaskIcon,
} from './MuseIcons';
import { AfterBellEmptyState, SPRING_SNAPPY } from './AfterBellMotionUI';

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

function deriveTakeawaysForLesson(recap: LessonRecapRecord): string[] {
  if (recap.lessonTitle.includes('暂态') || recap.lessonTitle.includes('换路')) {
    return [
      '换路瞬间仅电容端电压与电感电流保持连续，其余支路电流电压须按换路后等效电路重新求解。',
      '一阶电路三要素法：先由换路前稳态求初值，再求新激励下稳态终值，最后将独立源置零求等效电阻与时间常数。',
      '零状态阶跃响应上升至稳态值 63.2% 的时刻对应 1 个时间常数，工程上经过 5 个时间常数视作进入新稳态。',
    ];
  }
  if (recap.lessonTitle.includes('戴维南') || recap.lessonTitle.includes('受控源')) {
    return [
      '求端口开路电压时，网络内全部独立源与受控源均须完整保留，断开外接负载求端口电位差。',
      '求含受控源网络等效电阻时，仅独立源置零（电压源短路、电流源开路），受控源表征内部耦合不可置零。',
      '端口外加测试电源求端口电压电流比时，须严格核对关联或非关联参考方向符号。',
    ];
  }
  return [
    `紧扣《${recap.lessonTitle}》核心方程与参考方向约定，列式前先标注节点或回路正方向。`,
    recap.aiRecap?.highlights || '结合课堂推导与典型例题，先化简无源支路再代入边界条件。',
    recap.aiRecap?.painPoints || '注意排查受控源控制量支路及换路前后拓扑切换易错点。',
  ];
}

function matchMaterialsForRecap(recap: LessonRecapRecord, resources: ResourceFile[]): ResourceFile[] {
  const exact = resources.filter((r) => r.lessonTitle && r.lessonTitle === recap.lessonTitle);
  if (exact.length > 0) return exact;

  const numMatch = recap.lessonTitle.match(/第\s*(\d+)\s*[讲章]/);
  const num = numMatch ? numMatch[1] : '';
  return resources.filter((r) => {
    if (r.lessonTitle && num && r.lessonTitle.includes(num)) return true;
    if (recap.lessonTitle.includes('暂态') && (r.chapter.includes('6') || r.name.includes('暂态') || r.name.includes('换路'))) {
      return true;
    }
    if (recap.lessonTitle.includes('戴维南') && (r.chapter.includes('4') || r.name.includes('戴维南') || r.name.includes('受控源'))) {
      return true;
    }
    return false;
  });
}

function matchTasksForRecap(recap: LessonRecapRecord, packages: TaskPackage[]): TaskPackage[] {
  return packages.filter((p) => {
    if (p.taskOrigin !== 'lesson_post') return false;
    if (p.lessonTitle && p.lessonTitle === recap.lessonTitle) return true;
    if (recap.lessonTitle.includes('暂态') && (p.title.includes('暂态') || p.title.includes('换路'))) return true;
    if (recap.lessonTitle.includes('戴维南') && (p.title.includes('戴维南') || p.title.includes('受控源'))) return true;
    return false;
  });
}

/* ==================== 二级独立界面：往期课堂小结列表 ==================== */
export const StudentLessonSummaryListView: React.FC<{
  framed: boolean;
  student: StudentProfile;
  courseTitle: string;
  classNameLabel: string;
  recaps: LessonRecapRecord[];
  resources: ResourceFile[];
  packages: TaskPackage[];
  onBack: () => void;
  onSelectRecap: (recapId: string) => void;
}> = ({
  framed,
  student,
  courseTitle,
  classNameLabel,
  recaps,
  resources,
  packages,
  onBack,
  onSelectRecap,
}) => {
  const [filterSavedOnly, setFilterSavedOnly] = useState(false);

  const myRecaps = useMemo(
    () => recaps.filter((r) => !r.classId || r.classId === student.classId),
    [recaps, student.classId]
  );

  const savedCount = useMemo(
    () => myRecaps.filter((r) => r.studentTakeawaySaved).length,
    [myRecaps]
  );

  const visibleRecaps = useMemo(
    () => (filterSavedOnly ? myRecaps.filter((r) => r.studentTakeawaySaved) : myRecaps),
    [myRecaps, filterSavedOnly]
  );

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="往期课堂小结"
        subtitle={`${courseTitle} · ${classNameLabel}`}
        onBack={onBack}
      />

      <div className="px-5 py-2.5 border-b border-[#eceae8] flex items-center justify-between text-[12.5px] shrink-0">
        <span className="text-[#7c7689] tabular-nums">
          共归档 <strong className="text-[#1d1b24]">{myRecaps.length}</strong> 讲课堂小结
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterSavedOnly(false)}
            className={`h-7 px-3 rounded-full font-medium cursor-pointer transition-colors ${
              !filterSavedOnly ? 'bg-[#23202a] text-white' : 'bg-[#f3f2f6] text-[#6d6878]'
            }`}
          >
            全部课次
          </button>
          <button
            type="button"
            onClick={() => setFilterSavedOnly(true)}
            className={`h-7 px-3 rounded-full font-medium cursor-pointer transition-colors tabular-nums ${
              filterSavedOnly ? 'bg-[#6855b5] text-white' : 'bg-[#f3f2f6] text-[#6d6878]'
            }`}
          >
            已存笔记{savedCount > 0 ? ` (${savedCount})` : ''}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#eceae8] no-scrollbar">
        {visibleRecaps.length === 0 ? (
          <div className="py-10 px-4">
            <AfterBellEmptyState
              title={filterSavedOnly ? '暂无已收入笔记的小结' : '暂无往期课堂小结'}
              subtitle={
                filterSavedOnly
                  ? '点进任意一讲小结点击「收入我的笔记」，即可在此集中复习'
                  : '每次下课后，本堂核心要点、当堂资料与课后巩固都会自动归档于此'
              }
              pose="calm"
            />
          </div>
        ) : (
          visibleRecaps.map((rc) => {
            const myBonus = rc.interactionRecords
              .filter((ir) => ir.studentId === student.id)
              .reduce((s, x) => s + x.bonusPoints, 0);
            const lessonMats = matchMaterialsForRecap(rc, resources);
            const lessonTasks = matchTasksForRecap(rc, packages);
            const takeaways = deriveTakeawaysForLesson(rc);

            return (
              <motion.button
                key={rc.id}
                type="button"
                whileTap={{ scale: 0.99 }}
                transition={SPRING_SNAPPY}
                onClick={() => onSelectRecap(rc.id)}
                className="w-full px-5 py-4.5 text-left hover:bg-[#f7f6fa] transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="h-5.5 px-2.5 rounded-full bg-[#eef4f1] text-[#2f6e59] font-semibold inline-flex items-center">
                      已出勤
                    </span>
                    {myBonus > 0 && (
                      <span className="h-5.5 px-2 rounded-full bg-[#f2eefc] text-[#6855b5] font-semibold inline-flex items-center tabular-nums">
                        互动 +{myBonus} 分
                      </span>
                    )}
                    {rc.studentTakeawaySaved && (
                      <span className="h-5.5 px-2 rounded-full bg-[#fbf0e6] text-[#a85928] font-medium inline-flex items-center">
                        已存笔记
                      </span>
                    )}
                  </div>
                  <span className="text-[#8d8898] shrink-0">
                    {rc.dateLabel} · {rc.room}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16.5px] font-semibold text-[#1d1b24] leading-snug">
                    {rc.lessonTitle}
                  </h2>
                  <SoftChevronIcon size={16} className="text-[#b8b3c2] shrink-0" />
                </div>

                <p className="text-[13px] text-[#5e596c] line-clamp-2 leading-[1.58]">
                  要点：{takeaways[0]}
                </p>

                <div className="pt-1 flex items-center gap-3 text-[12px] text-[#847e92] tabular-nums">
                  <span>本节资料 {lessonMats.length} 份</span>
                  <span>·</span>
                  <span>课后巩固 {lessonTasks.length} 套</span>
                  {rc.doubtsSummary.length > 0 && (
                    <>
                      <span>·</span>
                      <span>课堂答疑 {rc.doubtsSummary.length} 条</span>
                    </>
                  )}
                </div>
              </motion.button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ==================== 三级独立界面：单堂课小结详情（要点 + 老师上传的本节课件 + 本节课后巩固直达） ==================== */
export const StudentLessonSummaryDetailView: React.FC<{
  framed: boolean;
  student: StudentProfile;
  recap: LessonRecapRecord;
  resources: ResourceFile[];
  packages: TaskPackage[];
  onBack: () => void;
  onToggleSaveNote: (recapId: string) => void;
  onOpenTaskDetail: (packageId: string) => void;
  onOpenMaterialSheet: (mat: ResourceFile) => void;
  onAskAssistant: (prompt: string) => void;
}> = ({
  framed,
  student,
  recap,
  resources,
  packages,
  onBack,
  onToggleSaveNote,
  onOpenTaskDetail,
  onOpenMaterialSheet,
  onAskAssistant,
}) => {
  const myInteractions = recap.interactionRecords.filter((ir) => ir.studentId === student.id);
  const myBonus = myInteractions.reduce((s, x) => s + x.bonusPoints, 0);
  const myPollAns = recap.pollSummary?.studentResponses.find((sr) => sr.studentId === student.id);

  const takeaways = useMemo(() => deriveTakeawaysForLesson(recap), [recap]);
  const lessonMaterials = useMemo(() => matchMaterialsForRecap(recap, resources), [recap, resources]);
  const lessonTasks = useMemo(() => matchTasksForRecap(recap, packages), [recap, packages]);

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="课堂小结详情"
        subtitle={`${recap.dateLabel} · ${recap.room}`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {/* 1. 课次标题与我的本堂足迹（纯纸面 1px 横线，零大框套小框） */}
        <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-3">
          <div>
            <h1 className="text-[19px] font-semibold text-[#1d1b24] leading-snug">
              {recap.lessonTitle}
            </h1>
            <div className="mt-1 text-[12.5px] text-[#8a8596]">
              {recap.courseName} · {recap.className} · 授课 {recap.durationLabel}
            </div>
          </div>

          <div className="pt-2 border-t border-[#f1eff5] grid grid-cols-3 text-center divide-x divide-[#f1eff5] tabular-nums">
            <div>
              <div className="text-[16px] font-semibold text-[#2f6e59]">已出勤</div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">本堂考勤</div>
            </div>
            <div>
              <div className="text-[16px] font-semibold text-[#6855b5]">
                {myBonus > 0 ? `+${myBonus} 分` : '0 分'}
              </div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">课堂加分</div>
            </div>
            <div>
              <div className="text-[16px] font-semibold text-[#1d1b24] truncate px-1">
                {myPollAns ? '已参与' : '未发起'}
              </div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">随堂快答</div>
            </div>
          </div>

          {myPollAns && recap.pollSummary && (
            <div className="rounded-[14px] bg-[#f7f6fb] px-3.5 py-2.5 text-[12.5px] text-[#555064] space-y-0.5">
              <div className="text-[#8a8596]">随堂快答：{recap.pollSummary.question}</div>
              <div>
                我的提交：<strong className="text-[#1d1b24]">{myPollAns.answerLabel}</strong>
              </div>
            </div>
          )}
        </section>

        {/* 2. 小铃 AI 核心三要点小结 */}
        <section className="px-5 py-4 border-b border-[#eceae8] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BunnyIcon size={18} strokeWidth={2} />
              <h2 className="text-[15.5px] font-semibold text-[#1d1b24]">本讲核心要点</h2>
            </div>
            <button
              type="button"
              onClick={() => onToggleSaveNote(recap.id)}
              className={`h-7.5 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                recap.studentTakeawaySaved
                  ? 'bg-[#efeaf9] text-[#6855b5]'
                  : 'bg-[#23202a] text-white'
              }`}
            >
              {recap.studentTakeawaySaved && <SoftCheckIcon size={12} />}
              <span>{recap.studentTakeawaySaved ? '已收入笔记' : '收入我的笔记'}</span>
            </button>
          </div>

          <ol className="space-y-2.5 text-[14px] text-[#2e2a3b] leading-[1.62]">
            {takeaways.map((pt, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#f2eefc] text-[#6855b5] text-[11.5px] font-semibold grid place-items-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={() =>
              onAskAssistant(`请围绕《${recap.lessonTitle}》的课堂核心要点，考我一道 1 分钟快检题并分步引导`)
            }
            className="muse-soft-btn w-full h-9.5 text-[13px]"
          >
            <BunnyIcon size={16} strokeWidth={2} />
            <span>让小铃结合本讲要点考我一题</span>
          </button>
        </section>

        {/* 3. 老师上传的本节课课程资料 */}
        <section className="px-5 py-4 border-b border-[#eceae8] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SoftFolderIcon size={17} className="text-[#b96d34]" />
              <h2 className="text-[15px] font-semibold text-[#1d1b24]">本节课课程资料</h2>
            </div>
            <span className="text-[12px] text-[#8a8596] tabular-nums">
              {lessonMaterials.length} 份
            </span>
          </div>

          {lessonMaterials.length === 0 ? (
            <p className="text-[13px] text-[#8d8898] py-1">老师暂未为本节课单独上传课件资料。</p>
          ) : (
            <div className="divide-y divide-[#f1eff5]">
              {lessonMaterials.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => onOpenMaterialSheet(mat)}
                  className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-[#f8f7fb] rounded-[12px] px-1 -mx-1 transition-colors cursor-pointer"
                >
                  <MuseFileTypeIcon fileType={mat.fileType} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-medium text-[#1d1b24] truncate">{mat.name}</div>
                    <div className="text-[11.5px] text-[#8d8898] tabular-nums">
                      {getDisplayExt(mat.fileType)} · {compactSize(mat.sizeLabel)} · {mat.uploaderName}老师上传
                    </div>
                  </div>
                  <SoftChevronIcon size={15} className="text-[#b8b3c2] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 4. 本讲配套课后巩固（点击推入栈，返回必回到本小结详情页！） */}
        <section className="px-5 py-4 border-b border-[#eceae8] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SoftTaskIcon size={17} className="text-[#6855b5]" />
              <h2 className="text-[15px] font-semibold text-[#1d1b24]">本讲课后巩固</h2>
            </div>
            <span className="text-[12px] text-[#8a8596] tabular-nums">
              {lessonTasks.length} 套
            </span>
          </div>

          {lessonTasks.length === 0 ? (
            <p className="text-[13px] text-[#8d8898] py-1">本讲暂无课后巩固练习。</p>
          ) : (
            <div className="divide-y divide-[#f1eff5]">
              {lessonTasks.map((pkg) => {
                const sub = (pkg.classSubmissions || []).find((s) => s.studentId === student.id);
                const isSubmitted = Boolean(pkg.submitted || sub);
                const isGraded = isSubmitted && (!sub || sub.reviewStatus !== 'needs_teacher');
                const score = sub ? sub.teacherScore ?? sub.aiScore : 90;

                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => onOpenTaskDetail(pkg.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#f8f7fb] rounded-[12px] px-1 -mx-1 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold text-[#1d1b24] truncate">
                        {pkg.title}
                      </div>
                      <div className="text-[12px] text-[#8a8596] mt-0.5 tabular-nums">
                        {pkg.category} · 共 {pkg.questions.length} 题 · {pkg.deadline} 截止
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isGraded ? (
                        <span className="h-6 px-2.5 rounded-full bg-[#efeaf9] text-[#6855b5] text-[12px] font-semibold inline-flex items-center tabular-nums">
                          {score} 分
                        </span>
                      ) : isSubmitted ? (
                        <span className="h-6 px-2.5 rounded-full bg-[#fbf0e6] text-[#a85928] text-[11.5px] font-semibold inline-flex items-center">
                          待批改
                        </span>
                      ) : (
                        <span className="h-6 px-2.5 rounded-full bg-[#23202a] text-white text-[11.5px] font-medium inline-flex items-center">
                          去完成
                        </span>
                      )}
                      <SoftChevronIcon size={15} className="text-[#b8b3c2]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. 本堂高频提问回顾 */}
        {recap.doubtsSummary.length > 0 && (
          <section className="px-5 py-4 space-y-2.5">
            <h2 className="text-[15px] font-semibold text-[#1d1b24]">本堂高频答疑</h2>
            <div className="divide-y divide-[#f1eff5]">
              {recap.doubtsSummary.map((d) => (
                <div key={d.id} className="py-2.5 space-y-1">
                  <div className="text-[13.5px] text-[#1d1b24] leading-[1.58]">{d.text}</div>
                  <div className="text-[12px] text-[#8a8596] tabular-nums">
                    {d.studentName} 提问 · {d.upvotes} 人同问 ·{' '}
                    <span className="text-[#6855b5]">{d.resolved ? '老师课堂已讲透' : '课后跟进'}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
