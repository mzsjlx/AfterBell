import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, MessageCircle, Rabbit, X } from 'lucide-react';
import type { StudentProfile } from '../../types';
import type { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { Empty, Find, usePager, WindowPane } from './CourseUI';

type Sort = 'no' | 'bonus' | 'score_desc' | 'score_asc';
type Action = (student: StudentProfile) => void;
type Row = { student: StudentProfile; gb: ReturnType<typeof computeStudentGradeBreakdown> };
export function DesktopMembers({
  filtered,
  total,
  brackets,
  share,
  query,
  search,
  band,
  filter,
  sort,
  order,
  csv,
  pdf,
  message,
  ask,
  quiz,
  remind,
}: {
  filtered: Row[];
  total: number;
  brackets: { label: string; count: number }[];
  share: readonly {
    key: 'classroomScore' | 'homeworkScore' | 'testScore' | 'examScore';
    short: string;
    label: string;
    weight: number;
  }[];
  query: string;
  search: (q: string) => void;
  band: number | null;
  filter: (b: number | null) => void;
  sort: Sort;
  order: (s: Sort) => void;
  csv: () => void;
  pdf: () => void;
  message: string | null;
  ask: Action;
  quiz: Action;
  remind: Action;
}) {
  const [choice, select] = useState<string | null>('');
  const [modal, setModal] = useState<'rules' | 'export' | null>(null);
  const { items, go, controls, page } = usePager(filtered, 7);
  const person = choice === null ? null : items.find((x) => x.student.id === choice) || items[0];
  function reset() {
    go(0);
    select('');
  }
  return (
    <>
      <header className="cu-head small">
        <h1>班级成员</h1>
        <small>{total} 人</small>
        <button className="cu-end" onClick={() => setModal('rules')}>
          评分构成
        </button>
        <button className="cu-btn" disabled={!filtered.length} onClick={() => setModal('export')}>
          <Download />
          导出
        </button>
      </header>
      <div className="cu-bar">
        <Find
          value={query}
          label="搜索姓名或学号"
          change={(v) => {
            search(v);
            reset();
          }}
        />
        <select
          aria-label="分数段"
          value={band ?? ''}
          onChange={(e) => {
            filter(e.target.value === '' ? null : Number(e.target.value));
            reset();
          }}
        >
          <option value="">全部分数段</option>
          {brackets.map((v, i) => (
            <option key={i} value={i}>
              {v.label}　{v.count} 人
            </option>
          ))}
        </select>
        <select
          aria-label="排序"
          value={sort}
          onChange={(e) => {
            order(e.target.value as Sort);
            reset();
          }}
        >
          <option value="no">学号排序</option>
          <option value="score_desc">高分优先</option>
          <option value="score_asc">低分优先</option>
          <option value="bonus">加分优先</option>
        </select>
      </div>
      {message && (
        <p className="cu-toast" role="status">
          {message}
        </p>
      )}
      {!filtered.length ? (
        <Empty
          text="没有匹配的学生"
          reset={() => {
            filter(null);
            search('');
            reset();
          }}
        />
      ) : (
        <div className={'cu-split' + (!person ? ' full' : '')}>
          <div className="cu-list">
            <div className="cu-row cu-tabletop">
              <span>学生</span>
              <span>出勤</span>
              <span>课堂加分</span>
              <span>总评</span>
            </div>
            <div className="cu-scroll" key={page}>
              {items.map(({ student: st, gb }) => (
                <button
                  className="cu-row"
                  key={st.id}
                  onClick={() => select(st.id)}
                  aria-pressed={person?.student.id === st.id}
                >
                  <span>
                    {st.name}
                    <small>{st.studentNo}</small>
                  </span>
                  <span>{gb.attendanceLabel}</span>
                  <em>+{gb.classroomBonus}</em>
                  <b>{gb.finalRegularScore}</b>
                </button>
              ))}
            </div>
            {controls}
          </div>
          {person && (
            <section className="cu-side">
              <div className="cu-scroll" key={person.student.id}>
                <div className="cu-section">
                  <h2>{person.student.name}</h2>
                  <small>{person.student.studentNo}</small>
                  <button className="cu-icon" aria-label="收起个人详情" onClick={() => select(null)}>
                    <X />
                  </button>
                </div>
                <div className="cu-metrics">
                  <span>
                    <b>{person.gb.finalRegularScore}</b>平时总评
                  </span>
                  <span>
                    <b>{person.gb.attendanceLabel}</b>出勤
                  </span>
                  <span>
                    <b>+{person.gb.classroomBonus}</b>课堂加分
                  </span>
                </div>
                {share.map((d) => (
                  <div className="cu-grade" key={d.key}>
                    {d.short}
                    <progress max="100" value={person.gb[d.key]} />
                    {person.gb[d.key]}
                  </div>
                ))}
                <h3 className="cu-divider">近期表现</h3>
                {!person.student.evidenceLogs.length && <small>暂无记录</small>}
                {person.student.evidenceLogs.slice(0, 4).map((ev) => (
                  <div className="cu-log" key={ev.id}>
                    <time>{ev.date}</time>
                    <span>
                      {ev.title}
                      <small>{ev.excerpt}</small>
                    </span>
                  </div>
                ))}
              </div>
              <footer>
                <button className="cu-btn" onClick={() => remind(person.student)}>
                  <MessageCircle />
                  发送提醒
                </button>
                <button className="cu-btn" onClick={() => ask(person.student)}>
                  <Rabbit />
                  问小铃
                </button>
                <button className="cu-btn main" onClick={() => quiz(person.student)}>
                  定向巩固
                </button>
              </footer>
            </section>
          )}
        </div>
      )}
      {modal === 'rules' && (
        <WindowPane title="平时总评构成" close={() => setModal(null)}>
          {share.map((d) => (
            <p className="cu-section" key={d.key}>
              {d.label}
              <b className="cu-end">{d.weight}%</b>
            </p>
          ))}
          <small>抢答与精选快答每加 1 分，总评增加 0.8 分，最高 100 分。</small>
        </WindowPane>
      )}
      {modal === 'export' && (
        <WindowPane title="导出成绩单" close={() => setModal(null)}>
          <p>当前筛选共 {filtered.length} 人</p>
          <footer>
            <button
              className="cu-btn"
              disabled={!filtered.length}
              onClick={() => {
                csv();
                setModal(null);
              }}
            >
              <FileSpreadsheet />
              导出 CSV
            </button>
            <button
              className="cu-btn main"
              disabled={!filtered.length}
              onClick={() => {
                pdf();
                setModal(null);
              }}
            >
              <FileText />
              打印 / PDF
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}
