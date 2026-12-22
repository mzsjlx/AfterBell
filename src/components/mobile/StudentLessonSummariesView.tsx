import React, { useMemo, useState } from 'react';
import { Bookmark, ChevronRight } from 'lucide-react';
import {
  LessonRecapRecord,
  ResourceFile,
  StudentProfile,
  TaskPackage,
} from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { splitDateLabelForColumn } from '../../utils/dateFormat';

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

/** 严格只产出面向学生的纯学科知识要点，绝不泄漏任何教师出勤或同频统计！ */
function deriveTakeawaysForLesson(recap: LessonRecapRecord): string[] {
  const title = recap.lessonTitle;
  if (title.includes('正弦') || title.includes('相量') || title.includes('谐振')) {
    return [
      '正弦稳态电路采用相量法将微积分方程转化为复代数方程，列式前须先标明关联参考方向。',
      '纯电感电压超前电流 90°，纯电容电流超前电压 90°；纯储能元件在一个周期内平均有功功率为零。',
      '串联谐振时感抗与容抗数值相等、相位相反，电感与电容端压有效值均放大为电源电压的 Q 倍。',
    ];
  }
  if (title.includes('暂态') || title.includes('换路')) {
    return [
      '换路瞬间仅电容端电压与电感电流保持连续，其余支路电流电压须按换路后等效电路重新求解。',
      '一阶电路三要素法：先由换路前稳态求初值，再求新激励下稳态终值，最后独立源置零求等效电阻与时间常数。',
      '零状态阶跃响应上升至稳态值 63.2% 的时刻对应 1 个时间常数 τ，工程上经 5τ 视作进入新稳态。',
    ];
  }
  if (title.includes('戴维南') || title.includes('受控源')) {
    return [
      '求端口开路电压时，网络内全部独立源与受控源均须完整保留，断开外接负载求端口电位差。',
      '求含受控源网络等效电阻时，仅独立源置零（电压源短路、电流源开路），受控源表征内部耦合不可置零。',
      '端口外加测试电源求伏安比时，须严格核对关联参考方向与控制量支路方程。',
    ];
  }
  if (title.includes('实验') || title.includes('示波器')) {
    return [
      '双通道示波器探头地线共地，测量回路电流时应将小采样电阻置于接地端一侧避免短路。',
      '标定 RC 充电时间常数 τ 时，可先测稳态幅值再移动光标对齐 63.2% 处读取对应横轴时间。',
      '分析理论与实测偏差时需计入信号源 50Ω 输出内阻与电容标称容差。',
    ];
  }
  return [
    `紧扣《${title}》核心电路方程与关联参考方向约定，列式前先标注独立节点与回路方向。`,
    '含无伴电压源时优先采用超节点消元，并补充受控源控制量辅助方程。',
    '结合本节配套讲义与课后巩固练习，复查边界条件与单位换算。',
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

/* ==================== 二级独立界面：学生端「往期课堂小结」（Day One + Bear 学习手账风） ==================== */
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
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader framed={framed} title="课堂小结" subtitle={courseTitle} onBack={onBack} />

      {/* 极简下划线 2 分段：全部课次 | 已收藏笔记 */}
      <div className="px-5 border-b border-[#F1F0F6] flex items-center gap-6 shrink-0">
        <button
          type="button"
          onClick={() => setFilterSavedOnly(false)}
          className={`relative py-2.5 text-[14px] cursor-pointer tabular-nums ${
            !filterSavedOnly ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
          }`}
        >
          全部 ({myRecaps.length})
          {!filterSavedOnly && (
            <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setFilterSavedOnly(true)}
          className={`relative py-2.5 text-[14px] cursor-pointer tabular-nums ${
            filterSavedOnly ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
          }`}
        >
          已收藏 ({savedCount})
          {filterSavedOnly && (
            <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]" />
          )}
        </button>
      </div>

      {/* Day One 极简手账行列表（零繁杂标签堆叠，清爽耐读） */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-10 divide-y divide-[#F2F1F7]">
        {visibleRecaps.length === 0 ? (
          <div className="py-16 text-center text-[13.5px] text-[#9A97A8]">
            {filterSavedOnly ? '尚未收藏任何课堂笔记' : '暂无已归档课堂小结'}
          </div>
        ) : (
          visibleRecaps.map((rc) => {
            const lessonMats = matchMaterialsForRecap(rc, resources);
            const lessonTasks = matchTasksForRecap(rc, packages);
            const myBonus = rc.interactionRecords
              .filter((ir) => ir.studentId === student.id)
              .reduce((s, x) => s + x.bonusPoints, 0);
            const { dateLine, timeLine } = splitDateLabelForColumn(rc.dateLabel);

            return (
              <button
                key={rc.id}
                type="button"
                onClick={() => onSelectRecap(rc.id)}
                className="w-full py-4 flex items-center gap-3 text-left active:bg-[#FAFAFC] cursor-pointer transition-colors"
              >
                <div className="w-[76px] shrink-0 tabular-nums">
                  <div className="text-[12px] font-semibold text-[#161520] whitespace-nowrap">{dateLine}</div>
                  <div className="text-[11px] text-[#9A97A8] mt-0.5">{timeLine}</div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[15px] font-semibold text-[#161520] truncate">
                      {rc.lessonTitle}
                    </span>
                    {rc.studentTakeawaySaved && (
                      <Bookmark size={12.5} fill="#6355D8" className="text-[#6355D8] shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 text-[12px] text-[#8E8B9E] truncate tabular-nums">
                    已出勤{myBonus > 0 ? ` · 互动 +${myBonus}` : ''} · 资料 {lessonMats.length} · 巩固 {lessonTasks.length}
                  </div>
                </div>

                <ChevronRight size={15} className="text-[#C2BFCE] shrink-0" />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ==================== 三级独立界面：学生端「单堂课小结详情」（Bear 极简学习笔记风） ==================== */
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
  const myBonus = recap.interactionRecords
    .filter((ir) => ir.studentId === student.id)
    .reduce((s, x) => s + x.bonusPoints, 0);

  const takeaways = useMemo(() => deriveTakeawaysForLesson(recap), [recap]);
  const lessonMaterials = useMemo(() => matchMaterialsForRecap(recap, resources), [recap, resources]);
  const lessonTasks = useMemo(() => matchTasksForRecap(recap, packages), [recap, packages]);

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader
        framed={framed}
        title="小结详情"
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={() => onToggleSaveNote(recap.id)}
            className={`h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              recap.studentTakeawaySaved
                ? 'bg-[#EFEBF9] text-[#5B4BC8]'
                : 'bg-[#F5F4F8] text-[#282638]'
            }`}
          >
            <Bookmark size={12.5} fill={recap.studentTakeawaySaved ? 'currentColor' : 'none'} />
            <span>{recap.studentTakeawaySaved ? '已收藏' : '收藏'}</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        {/* 标题与个人出勤状态 */}
        <section className="px-5 pt-4 pb-4 border-b border-[#F1F0F6]">
          <h1 className="text-[19px] font-semibold text-[#161520] leading-snug">
            {recap.lessonTitle}
          </h1>
          <div className="mt-1.5 text-[12.5px] text-[#8E8B9E] tabular-nums">
            {recap.dateLabel} · {recap.room} · 已出勤{myBonus > 0 ? ` · 互动 +${myBonus} 分` : ''}
          </div>
        </section>

        {/* 纯学科核心要点笔记（彻底修复教师出勤统计文案泄漏问题！） */}
        <section className="px-5 py-5 border-b border-[#F1F0F6] space-y-4">
          <div className="text-[13px] font-semibold text-[#8E8B9E]">核心知识要点</div>
          <ol className="space-y-3.5">
            {takeaways.map((pt, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-[#F2F0FA] text-[#5B4BC8] text-[11.5px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <p className="text-[14.5px] leading-[1.7] text-[#262434]">{pt}</p>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={() => onAskAssistant(`围绕《${recap.lessonTitle}》的核心知识点，帮我出 1 道自测巩固题`)}
            className="w-full h-10 rounded-full bg-[#F5F4F8] text-[#5B4BC8] text-[13.5px] font-medium cursor-pointer"
          >
            让小铃结合本讲要点考我一题
          </button>
        </section>

        {/* 本节课件资料 */}
        <section className="px-5 py-4 border-b border-[#F1F0F6]">
          <div className="flex items-center justify-between text-[13px] text-[#8E8B9E] mb-1">
            <span>本节配套课件</span>
            <span className="tabular-nums">{lessonMaterials.length} 份</span>
          </div>
          {lessonMaterials.length === 0 ? (
            <div className="py-4 text-[13px] text-[#9A97A8]">本节暂无上传课件</div>
          ) : (
            <div className="divide-y divide-[#F3F2F7]">
              {lessonMaterials.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => onOpenMaterialSheet(mat)}
                  className="w-full py-3 flex items-center gap-3 text-left active:bg-[#FAFAFC] cursor-pointer"
                >
                  <MuseFileTypeIcon fileType={mat.fileType} attachmentName={mat.attachmentName} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14.5px] font-medium text-[#161520] truncate">{mat.name}</div>
                    <div className="text-[11.5px] text-[#9491A3] mt-0.5 tabular-nums">
                      {getDisplayExt(mat.fileType, mat.attachmentName)} · {compactSize(mat.sizeLabel)}
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[#C2BFCE] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 本讲课后巩固 */}
        {lessonTasks.length > 0 && (
          <section className="px-5 py-4 border-b border-[#F1F0F6]">
            <div className="text-[13px] text-[#8E8B9E] mb-1">本讲课后巩固</div>
            <div className="divide-y divide-[#F3F2F7]">
              {lessonTasks.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => onOpenTaskDetail(pkg.id)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left active:bg-[#FAFAFC] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#161520] truncate">{pkg.title}</div>
                    <div className="text-[12px] text-[#8E8B9E] mt-0.5 tabular-nums">
                      {pkg.questions.length} 题 · {pkg.deadline} 截止
                    </div>
                  </div>
                  <span className="text-[13px] font-medium text-[#6355D8] shrink-0">
                    {pkg.submitted ? '查看' : '去作答'}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 本堂高频答疑 */}
        {recap.doubtsSummary.length > 0 && (
          <section className="px-5 py-4">
            <div className="text-[13px] text-[#8E8B9E] mb-1">本堂高频答疑</div>
            <div className="divide-y divide-[#F3F2F7]">
              {recap.doubtsSummary.map((d) => (
                <div key={d.id} className="py-3 space-y-1">
                  <div className="text-[14px] font-medium text-[#161520] leading-[1.55]">{d.text}</div>
                  <div className="text-[11.5px] text-[#9491A3] tabular-nums">
                    {d.upvotes} 人同问 · {d.resolved ? '课堂已讲' : '课后跟进'}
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
