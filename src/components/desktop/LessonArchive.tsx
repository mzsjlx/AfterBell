import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, ArrowDown, ArrowUp } from 'lucide-react';
import type { AppState, LessonRecapRecord as Lesson, LiveClassActions, StudentProfile } from '../../types';
import { lecture, topic, resourcesFor, tasksFor, myBonus } from '../../services/progress';
import { Find, Empty, matches, usePager } from './CourseUI';
import { Save, Tabs, Select } from './ProgressUI';

export function Month({
  values,
  value,
  change,
}: {
  values: string[];
  value: string;
  change: (s: string) => void;
}) {
  const months = Array.from(new Set(values.map((d) => d.slice(0, 7)).filter((d) => /^\d{4}-\d\d$/.test(d))))
    .sort()
    .reverse();
  return (
    <Select
      label="月份"
      value={value}
      change={change}
      options={[
        ['', '全部月份'],
        ...months.map((d): [string, string] => [d, d.replace('-', ' 年 ') + ' 月']),
      ]}
    />
  );
}
export function LessonArchive({
  state,
  lessons,
  student,
  actions,
  switcher,
  show,
  back,
}: {
  state: AppState;
  lessons: Lesson[];
  student?: StudentProfile;
  actions?: LiveClassActions;
  switcher: ReactNode;
  show: (l: Lesson, sequence: string[]) => void;
  back?: () => void;
}) {
  const [q, search] = useState(''),
    [tab, choose] = useState(0),
    [month, set] = useState(''),
    [asc, reverse] = useState(false);
  const types = ['全部', '新授课', '习题课', '实验课', '复习课'];
  const list = lessons.filter(
    (l) =>
      matches(q, l.lessonTitle, l.className, l.dateLabel, l.room, l.lessonType) &&
      l.dateLabel.startsWith(month)
  );
  const rows = list.filter((l) => !tab || (student ? l.studentTakeawaySaved : l.lessonType === types[tab]));
  if (asc) rows.reverse();
  const { items, controls, go } = usePager(rows, 5);
  const latest = lessons[0],
    sequence = rows.map((l) => l.id);
  const count = lessons.reduce((n, l) => n + l.doubtsSummary.filter((d) => !d.resolved).length, 0);
  const read = (l: Lesson) => show(l, sequence.includes(l.id) ? sequence : lessons.map((r) => r.id));
  return (
    <>
      <header className="cu-head">
        {back && (
          <button aria-label="返回" className="cu-icon" onClick={back}>
            <ArrowLeft />
          </button>
        )}
        <h1>{student ? '往期小结' : '课堂复盘'}</h1>
        <Find
          label={student ? '搜索小结' : '搜索课次或主题'}
          value={q}
          change={(v) => {
            search(v);
            go(0);
          }}
        />
        {switcher}
      </header>
      {latest ? (
        <>
          <section className={'pg-banner' + (student ? '' : ' teacher')}>
            <small>
              {student
                ? '最近一讲　 /　 ' + latest.dateLabel.split(' ')[0]
                : state.opsConfig.courseTitle + '　 /　 ' + state.opsConfig.semester}
            </small>
            <h2 title={student ? topic(latest) : undefined}>{student ? topic(latest) : '教学手记'}</h2>
            {student ? (
              <button className="cu-btn main" onClick={() => read(latest)}>
                阅读小结 <ArrowRight />
              </button>
            ) : (
              <span>
                {lessons.length} 堂课　·　{count} 个疑问待跟进
              </span>
            )}
          </section>
          <Tabs
            tab={tab}
            choose={(v) => {
              choose(v);
              go(0);
            }}
            labels={
              student
                ? ['全部 ' + list.length, '已收藏 ' + list.filter((l) => l.studentTakeawaySaved).length]
                : types
            }
          >
            <Month
              values={lessons.map((l) => l.dateLabel)}
              value={month}
              change={(v) => {
                set(v);
                go(0);
              }}
            />
            <button
              onClick={() => {
                reverse(!asc);
                go(0);
              }}
            >
              时间 {asc ? <ArrowUp /> : <ArrowDown />}
            </button>
          </Tabs>
          <div className="pg-scroll">
            {items.map((l) => {
              const pending = l.doubtsSummary.filter((d) => !d.resolved).length;
              const pts = student ? myBonus(l, student.id) : 0;
              return (
                <div key={l.id} className="pg-lesson">
                  <button onClick={() => read(l)}>
                    <span>
                      <b>{l.dateLabel.slice(5, 10).replace('-', '.')}</b>
                      <small>{l.dateLabel.slice(11, 16)}</small>
                    </span>
                    <span>
                      {lecture(l)}
                      <small>{student ? l.durationLabel : l.className}</small>
                    </span>
                    <span>
                      <strong>{topic(l)}</strong>
                      <small>
                        {student
                          ? [
                              '资料 ' + resourcesFor(state, l).length,
                              '巩固 ' + tasksFor(state, l).length,
                              pts ? '互动 +' + pts : '',
                            ]
                              .filter(Boolean)
                              .join('　·　')
                          : l.lessonType}
                      </small>
                    </span>
                    {!student && (
                      <>
                        <span>
                          {l.presentCount} / {l.totalCount} 到课
                        </span>
                        {pending ? (
                          <em>{pending} 个待跟进</em>
                        ) : (
                          <span>{l.paceCount === 0 ? '暂无反馈' : l.paceGoodPct + '% 同频'}</span>
                        )}
                      </>
                    )}
                    <ChevronRight />
                  </button>
                  {student && <Save lesson={l} actions={actions} />}
                </div>
              );
            })}
            {!rows.length && (
              <Empty
                text={tab && student ? '没有符合条件的收藏' : '没有符合条件的课堂'}
                reset={() => {
                  choose(0);
                  search('');
                  set('');
                  go(0);
                }}
              />
            )}
          </div>
          {controls}
        </>
      ) : (
        <Empty text="这门课还没有归档的课堂" />
      )}
    </>
  );
}
