import {summarizePoll} from '../../services/lesson';
import React, { useMemo, useState } from 'react';
import { AfterBellBunnySprite } from './AfterBellMotionUI';
import {
  Bookmark,
  ChevronRight,
  BookOpen,
  PenLine,
  Paperclip,
  NotebookPen,
  MessageCircle,
  Clock3,
  MapPin,
} from 'lucide-react';
import { LessonRecapRecord, ResourceFile, StudentProfile, TaskPackage } from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { splitDateLabelForColumn } from '../../utils/dateFormat';

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

/** 严格只产出面向学生的纯学科知识要点，绝不泄漏任何教师出勤或同频统计！ */
export function deriveTakeawaysForLesson(recap: LessonRecapRecord): string[] {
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
  if (title.includes('RC 电路') || title.includes('示波器')) {
    return [
      '双通道示波器探头地线共地，测量回路电流时应将小采样电阻置于接地端一侧避免短路。',
      '标定 RC 充电时间常数 τ 时，可先测稳态幅值再移动光标对齐 63.2% 处读取对应横轴时间。',
      '分析理论与实测偏差时需计入信号源 50Ω 输出内阻与电容标称容差。',
    ];
  }
  return ['用一句话概括「' + title + '」的主要内容。', '选一个课堂例子，试着用自己的话讲给同桌听。'];
}

function matchMaterialsForRecap(recap: LessonRecapRecord, resources: ResourceFile[]): ResourceFile[] {
  const exact = resources.filter((r) => r.lessonTitle && r.lessonTitle === recap.lessonTitle);
  if (exact.length > 0) return exact;
  const numMatch = recap.lessonTitle.match(/第\s*(\d+)\s*[讲章]/);
  const num = numMatch ? numMatch[1] : '';
  return resources.filter((r) => {
    if (r.lessonTitle && num && r.lessonTitle.includes(num)) return true;
    if (
      recap.lessonTitle.includes('暂态') &&
      (r.chapter.includes('6') || r.name.includes('暂态') || r.name.includes('换路'))
    ) {
      return true;
    }
    if (
      recap.lessonTitle.includes('戴维南') &&
      (r.chapter.includes('4') || r.name.includes('戴维南') || r.name.includes('受控源'))
    ) {
      return true;
    }
    return false;
  });
}

function matchTasksForRecap(recap: LessonRecapRecord, packages: TaskPackage[]): TaskPackage[] {
  return packages.filter((p) => {
    if (p.taskOrigin !== 'lesson_post') return false;
    if (p.lessonTitle && p.lessonTitle === recap.lessonTitle) return true;
    if (recap.lessonTitle.includes('暂态') && (p.title.includes('暂态') || p.title.includes('换路')))
      return true;
    if (
      recap.lessonTitle.includes('戴维南') &&
      (p.title.includes('戴维南') || p.title.includes('受控源'))
    )
      return true;
    return false;
  });
}

// 往期课堂小结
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
}> = ({ framed, student, courseTitle, recaps, resources, packages, onBack, onSelectRecap }) => {
  const [filterSavedOnly, setFilterSavedOnly] = useState(false);

  const myRecaps = useMemo(
    () => recaps.filter((r) => !r.classId || r.classId === student.classId),
    [recaps, student.classId]
  );

  const savedCount = useMemo(() => myRecaps.filter((r) => r.studentTakeawaySaved).length, [myRecaps]);

  const visibleRecaps = useMemo(
    () => (filterSavedOnly ? myRecaps.filter((r) => r.studentTakeawaySaved) : myRecaps),
    [myRecaps, filterSavedOnly]
  );

  return (
    <div className="muse-subpage st-page st-journal-list">
      <MuseSubpageHeader framed={framed} title="课堂小结" subtitle={courseTitle} onBack={onBack} />
      <div className="st-scroll st-inset">
        <div className="st-tabs st-wide">
          <button aria-pressed={!filterSavedOnly} onClick={() => setFilterSavedOnly(false)}>
            全部 <span>{myRecaps.length}</span>
          </button>
          <button aria-pressed={filterSavedOnly} onClick={() => setFilterSavedOnly(true)}>
            已收藏 <span>{savedCount}</span>
          </button>
        </div>
        {visibleRecaps.length === 0 ? (
          <div className="st-empty">
            <AfterBellBunnySprite pose="calm" size={96} />
            {filterSavedOnly ? '还没有收藏的小结' : '还没有课堂小结'}
          </div>
        ) : (
          visibleRecaps.map((rc) => {
            const lessonMats = matchMaterialsForRecap(rc, resources);
            const lessonTasks = matchTasksForRecap(rc, packages);
            const myBonus = rc.interactionRecords
              .filter((ir) => ir.studentId === student.id)
              .reduce((s, x) => s + x.bonusPoints, 0);
            const { dateLine, timeLine } = splitDateLabelForColumn(rc.dateLabel);
            const parts = rc.lessonTitle.split(' · ');
            return (
              <button key={rc.id} className="st-journal" onClick={() => onSelectRecap(rc.id)}>
                <header>
                  <time dateTime={dateLine} aria-label={dateLine}>
                    {/^\d{4}-\d{2}-\d{2}$/.test(dateLine) ? (
                      <>
                        <strong>{dateLine.slice(-2)}</strong>
                        <em>{Number(dateLine.slice(5, 7))} 月</em>
                      </>
                    ) : (
                      <em>{dateLine}</em>
                    )}
                  </time>
                  <small>{timeLine}</small>
                </header>
                <article data-tint={myRecaps.indexOf(rc) % 2}>
                  <div>
                    <BookOpen size={16} />
                    {parts.length > 1 ? parts[0] : '课堂笔记'}
                    <span />
                    {rc.studentTakeawaySaved ? (
                      <Bookmark className="st-flag" fill="currentColor" aria-label="已收藏" size={21} />
                    ) : (
                      <ChevronRight size={17} />
                    )}
                  </div>
                  <h2 style={{ textWrap: 'balance' }}>{parts.length > 1 ? parts.slice(1).join(' · ') : parts[0]}</h2>
                  <p>{deriveTakeawaysForLesson(rc)[0]}</p>
                  <footer>
                    <small>
                      <Paperclip size={14} />
                      资料 {lessonMats.length}
                    </small>
                    <small>
                      <NotebookPen size={14} />
                      巩固 {lessonTasks.length}
                    </small>
                  </footer>
                  <aside>
                    <Clock3 size={15} />
                    {rc.durationLabel}
                    {myBonus > 0 && <span>互动 +{myBonus}</span>}
                  </aside>
                </article>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

// 单堂课小结详情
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

  const parts = recap.lessonTitle.split(' · ');
  const { dateLine, timeLine } = splitDateLabelForColumn(recap.dateLabel);
  const answers = (recap.polls?.length ? recap.polls.map(p => summarizePoll(p)) :
    recap.pollSummary ? [recap.pollSummary] : []).map(p => ({
      question:p.question, text:p.studentResponses.find(a => a.studentId === student.id)?.answerLabel
    })).filter(a => a.text);
  return (
    <div className="muse-subpage st-page st-journal-entry">
      <MuseSubpageHeader
        framed={framed}
        title="小结详情"
        onBack={onBack}
        rightSlot={
          <button
            className="st-filter"
            aria-label={recap.studentTakeawaySaved ? '已收藏，取消收藏笔记' : '收藏笔记'}
            aria-pressed={!!recap.studentTakeawaySaved}
            onClick={() => onToggleSaveNote(recap.id)}
          >
            <Bookmark size={15} fill={recap.studentTakeawaySaved ? 'currentColor' : 'none'} />
            {recap.studentTakeawaySaved ? '已收藏' : '收藏'}
          </button>
        }
      />
      <div className="st-scroll st-inset">
        <header className="st-record">
          <div>
            <em>
              <BookOpen size={16} />
              {parts.length > 1 ? parts[0] : '课堂笔记'}
            </em>
            <small>
              {recap.durationLabel}
              {myBonus > 0 && <b>互动 +{myBonus} 分</b>}
            </small>
          </div>
          <h1>{parts.length > 1 ? parts.slice(1).join(' · ') : parts[0]}</h1>
          <small>
            <Clock3 size={14} />
            <time>
              {dateLine} {timeLine}
            </time>
            {recap.room && (
              <>
                <MapPin size={14} />
                {recap.room}
              </>
            )}
          </small>
          <span className="st-note-flag" data-on={!!recap.studentTakeawaySaved} aria-hidden="true" />
        </header>
        <section className="st-notes">
          <h2>
            <PenLine size={17} />
            课堂要点
          </h2>
          <ol>
            {takeaways.map((pt, i) => (
              <li key={i}>
                <i>{i + 1}</i>
                <p>{pt}</p>
              </li>
            ))}
          </ol>
          <button
            onClick={() =>
              onAskAssistant('围绕《' + recap.lessonTitle + '》的核心知识点，帮我出 1 道自测巩固题')
            }
          >
            <span className="letter-pet pose-headset" aria-hidden="true" />
            小铃，考我一题
            <ChevronRight size={17} />
          </button>
        </section>
        <div className="st-section">
          <h2>
            配套课件<sup>{lessonMaterials.length}</sup>
          </h2>
        </div>
        {lessonMaterials.length === 0 ? (
          <small>本节暂无课件</small>
        ) : (
          <section className="st-journal-mats">
            {lessonMaterials.map((mat) => (
              <div key={mat.id}>
                <button onClick={() => onOpenMaterialSheet(mat)}>
                  <MuseFileTypeIcon
                    fileType={mat.fileType}
                    attachmentName={mat.attachmentName}
                    size={38}
                  />
                  <div>
                    <strong>{mat.name}</strong>
                    <small>
                      {getDisplayExt(mat.fileType, mat.attachmentName)} · {compactSize(mat.sizeLabel)}
                    </small>
                  </div>
                  <ChevronRight size={17} />
                </button>
              </div>
            ))}
          </section>
        )}
        {lessonTasks.length > 0 && (
          <>
            <div className="st-section">
              <h2>
                课后巩固<sup>{lessonTasks.length}</sup>
              </h2>
            </div>
            <section className="st-journal-mats">
              {lessonTasks.map((pkg) => (
                <div key={pkg.id}>
                  <button onClick={() => onOpenTaskDetail(pkg.id)}>
                    <span className="st-journal-task">
                      <NotebookPen size={20} />
                    </span>
                    <div>
                      <strong>{pkg.title}</strong>
                      <small>
                        {pkg.questions.length} 题 · {pkg.deadline} 截止
                      </small>
                    </div>
                    <b>
                      {pkg.submitted ||
                      pkg.classSubmissions?.some((item) => item.studentId === student.id)
                        ? '查看'
                        : '去作答'}
                    </b>
                    <ChevronRight size={17} />
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
        {answers.length > 0 && (
          <>
            <div className="st-section">
              <h2>我的快答</h2>
            </div>
            {answers.map((answer, i) => <article className="st-journal-answer" key={i}>
              <h3>
                <MessageCircle size={17} />
                {answer.question}
              </h3>
              <p>{answer.text}</p>
            </article>)}
          </>
        )}
        {recap.doubtsSummary.length > 0 && (
          <>
            <div className="st-section">
              <h2>课堂答疑</h2>
            </div>
            {recap.doubtsSummary.map((d) => (
              <article key={d.id} className="st-log">
                <h3>{d.text}</h3>
                <small>
                  {d.upvotes} 人同问 · {d.resolved ? '课堂已讲' : '课后跟进'}
                </small>
              </article>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
