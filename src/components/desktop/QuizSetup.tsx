import { useState } from 'react';
import { ArrowRight, Minus, Plus, X, PencilLine, MapPin, Send } from 'lucide-react';
import type { AppState, ResourceFile, TaskOrigin, TaskCategory, TaskPackage } from '../../types';
import { kinds, kindNames, durationFor } from '../../services/authoring';
import { Find, matches, WindowPane, Cover, Empty, usePager } from './CourseUI';

export type Settings = {
  ids: string[];
  category: TaskCategory;
  origin: TaskOrigin;
  title: string;
  deadline: string;
  duration: string;
  counts: number[];
  extension: boolean;
  note: string;
};
export type Mode = NonNullable<TaskPackage['questionSource']>;
export const modeName = { model: 'AI 生成', manual: '手动命题', examples: '电路示例题库' };
export const sourceLabel = (o?: TaskOrigin) => (o === 'lesson_post' ? '课后巩固' : '资料专题');

function Picker({
  files,
  add,
  close,
}: {
  files: ResourceFile[];
  add: (ids: string[]) => void;
  close: () => void;
}) {
  const [query, search] = useState('');
  const [chosen, pick] = useState<string[]>([]);
  const { go, items, controls } = usePager(
    files.filter((f) => matches(query, f.name, f.lessonTitle, f.chapter, f.fileType)),
    6,
  );
  return (
    <WindowPane title="添加资料" close={close}>
      <Find
        value={query}
        change={(q) => {
          search(q);
          go(0);
        }}
        label="搜索资料或章节"
      />
      <div className="qa-scroll qa-picker">
        {items.map((f) => (
          <label className="qa-row" key={f.id}>
            <input
              type="checkbox"
              checked={chosen.includes(f.id)}
              onChange={(e) =>
                pick(e.target.checked ? [...chosen, f.id] : chosen.filter((id) => id !== f.id))
              }
            />
            <span>
              {f.name}
              <small>
                {f.fileType}　·　{f.chapter}
              </small>
            </span>
          </label>
        ))}
        {!items.length && <p>暂无可添加的资料</p>}
      </div>
      {controls}
      <footer className="qa-actions">
        <button className="cu-btn" onClick={close}>
          取消
        </button>
        <button className="cu-btn main" disabled={!chosen.length} onClick={() => add(chosen)}>
          添加 {chosen.length} 份
        </button>
      </footer>
    </WindowPane>
  );
}

export function QuizSetup({
  form: f,
  files,
  library,
  change,
  mode,
  generate,
  resume,
  applySchedule,
  block,
}: {
  form: Settings;
  files: ResourceFile[];
  library: ResourceFile[];
  change: (v: Partial<Settings>) => void;
  mode: Mode;
  generate: (mode: Mode) => void;
  resume?: () => void;
  applySchedule?: () => void;
  block: string;
}) {
  const [picker, show] = useState(false);
  const [reading, read] = useState<ResourceFile | null>(null);
  const count = f.counts.reduce((a, b) => a + b, 0);
  const adjust = (i: number, value: number) =>
    change({ counts: f.counts.map((n, j) => (j === i ? Math.max(0, Math.min(20, Math.trunc(value))) : n)) });
  return (
    <div className="qa-setup">
      <section className="qa-col qa-sources">
        <h2>
          出题资料 <small>{files.length} 份</small>
        </h2>
        {files.length !== f.ids.length && (
          <button className="qa-link qa-danger" onClick={() => change({ ids: files.map((x) => x.id) })}>
            清除已失效的资料
          </button>
        )}
        <div className="qa-scroll">
          {files.map((m, i) => (
            <div key={m.id} className="qa-file qa-row">
              <button onClick={() => read(m)} title={m.name}>
                <Cover index={i} name={m.name.slice(0, 8)} />
                <span>
                  <b>{m.name}</b>
                  <small>
                    {m.fileType}　·　{m.sizeLabel}
                  </small>
                </span>
              </button>
              <button
                className="cu-icon"
                aria-label={'移除 ' + m.name}
                disabled={files.length <= 1}
                onClick={() => change({ ids: files.filter((x) => x !== m).map((x) => x.id) })}
              >
                <X />
              </button>
            </div>
          ))}
          <button className="qa-link" onClick={() => show(true)}>
            <Plus />
            添加资料
          </button>
        </div>
        <div className="qa-footnote">
          <b>{modeName[mode]}</b>
          <p>
            {mode === 'model'
              ? '提交资料名称、章节、摘要和命题侧重点，不含附件全文。'
              : mode === 'examples'
                ? '内置题仅供演示，未读取附件，题量较多时会重复。'
                : '当前资料没有可用的示例题，可按题型填写题目。'}
          </p>
        </div>
      </section>
      <section className="qa-col qa-settings">
        <div className="qa-scroll">
          <h2>出题设置</h2>
          <div className="qa-fields">
            <div className="qa-field">
              <b>来源</b>
              <div className="qa-seg">
                {(['material_self', 'lesson_post'] as const).map((o) => (
                  <button key={o} aria-pressed={o === f.origin} onClick={() => change({ origin: o })}>
                    {sourceLabel(o)}
                  </button>
                ))}
              </div>
            </div>
            <div className="qa-field">
              <b>类型</b>
              <div className="qa-seg">
                {(['作业', '测试', '考试'] as const).map((c) => (
                  <button
                    key={c}
                    aria-pressed={c === f.category}
                    onClick={() =>
                      change({
                        category: c,
                        duration: f.duration === durationFor(f.category) ? durationFor(c) : f.duration,
                      })
                    }
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <label className="qa-field">
              <b>标题</b>
              <input
                aria-label="任务标题"
                value={f.title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <div className="qa-two">
              <label className="qa-field">
                <b>截止时间</b>
                <input
                  type="datetime-local"
                  value={f.deadline.replace(' ', 'T')}
                  onChange={(e) => change({ deadline: e.target.value.replace('T', ' ') })}
                />
              </label>
              <label className="qa-field">
                <b>时长</b>
                <input
                  aria-label="作答时长"
                  list="qa-times"
                  value={f.duration}
                  onChange={(e) => change({ duration: e.target.value })}
                />
              </label>
              <datalist id="qa-times">
                {['不限时', '15 分钟', '25 分钟', '45 分钟', '60 分钟', '90 分钟', '120 分钟'].map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>
          <div className="qa-row qa-rule">
            <h3>题型与数量</h3>
            <span>共 {count} 题</span>
          </div>
          <div className="qa-row qa-counters">
            {kinds.map((k, i) => (
              <div key={k}>
                <b>{kindNames[k]}</b>
                <div>
                  <button
                    aria-label={'减少' + kindNames[k]}
                    disabled={!f.counts[i]}
                    onClick={() => adjust(i, f.counts[i] - 1)}
                  >
                    <Minus />
                  </button>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    aria-label={kindNames[k] + '数量'}
                    value={f.counts[i]}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => adjust(i, Number(e.target.value))}
                  />
                  <button
                    aria-label={'增加' + kindNames[k]}
                    disabled={f.counts[i] === 20}
                    onClick={() => adjust(i, f.counts[i] + 1)}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="qa-row qa-rule">
            <h3>
              选做拓展 <small>交卷后每题 3 问</small>
            </h3>
            <button
              className="qa-switch"
              role="switch"
              aria-label="选做拓展"
              aria-checked={f.extension}
              onClick={() => change({ extension: !f.extension })}
            >
              <i />
            </button>
          </div>
          <label className="qa-note">
            <b>命题侧重点</b>
            <textarea
              rows={2}
              placeholder="可选，填写希望重点考查的内容"
              aria-label="命题侧重点"
              value={f.note}
              onChange={(e) => change({ note: e.target.value })}
            />
          </label>
        </div>
        <footer className="qa-actions">
          {resume && (
            <button className="qa-link" onClick={resume}>
              返回原稿
            </button>
          )}
          {block && <small className="qa-error">{block}</small>}
          {applySchedule && (
            <button className="cu-btn main" onClick={applySchedule}>
              沿用原题
              <ArrowRight />
            </button>
          )}
          {!applySchedule && mode !== 'manual' && (
            <button className="cu-btn" disabled={!!block} onClick={() => generate('manual')}>
              <PencilLine />
              手动命题
            </button>
          )}
          {!applySchedule && (
            <button className="cu-btn main" disabled={!!block} onClick={() => generate(mode)}>
              {mode === 'manual' ? '手动命题' : '生成 ' + count + ' 题'}
              <ArrowRight />
            </button>
          )}
        </footer>
      </section>
      {picker && (
        <Picker
          files={library.filter((x) => !f.ids.includes(x.id))}
          add={(ids) => {
            change({ ids: [...files.map((x) => x.id), ...ids] });
            show(false);
          }}
          close={() => show(false)}
        />
      )}
      {reading && (
        <WindowPane title="出题资料" close={() => read(null)}>
          <div className="qa-scroll qa-prose">
            <h3>{reading.name}</h3>
            <small>
              {reading.chapter}　·　{reading.textContent ? '正文' : '资料摘要'}
            </small>
            <p>{reading.textContent || reading.summary || '暂无摘要'}</p>
          </div>
        </WindowPane>
      )}
    </div>
  );
}

export function QuizAudience({
  state,
  draft,
  ids,
  setIds,
  send,
  block,
}: {
  state: AppState;
  draft: TaskPackage;
  ids: string[];
  setIds: (v: string[]) => void;
  send: () => void;
  block: string;
}) {
  const [q, search] = useState('');
  const list = state.classes.filter((c) => matches(q, c.name, c.room, c.major));
  const selected = state.classes.filter((c) => ids.includes(c.id));
  const total = selected.reduce((a, c) => a + c.studentCount, 0);
  const all = list.length > 0 && list.every((c) => ids.includes(c.id));
  const toggle = () =>
    setIds(
      all
        ? ids.filter((id) => !list.some((c) => c.id === id))
        : Array.from(new Set([...ids, ...list.map((c) => c.id)])),
    );
  const hidden = selected.filter((c) => !list.includes(c)).length;
  return (
    <div className="qa-audience">
      <section className="qa-col qa-classes">
        <h2>
          接收班级{' '}
          <small>
            已选 {selected.length} / {state.classes.length}
          </small>
        </h2>
        <div className="qa-row">
          <Find label="搜索班级" value={q} change={search} />
          <button className="qa-link" disabled={!list.length} onClick={toggle}>
            {all ? '取消全选' : '全选'}
            {q.trim() ? '匹配班级' : ''}
          </button>
        </div>
        {hidden > 0 && <small className="qa-warn">另有 {hidden} 个已选班级在筛选范围外</small>}
        <div className="qa-scroll">
          {list.map((c) => (
            <label key={c.id} className="qa-row">
              <input
                type="checkbox"
                aria-label={c.name}
                checked={ids.includes(c.id)}
                onChange={(e) => setIds(e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))}
              />
              <span>
                <b>{c.name}</b>
                <small>
                  <MapPin />
                  {c.room || c.major}
                </small>
              </span>
              <strong>{c.studentCount} 人</strong>
            </label>
          ))}
          {!list.length && (
            <Empty text={q ? '没有匹配的班级' : '暂无班级'} reset={q ? () => search('') : undefined} />
          )}
        </div>
        <small>按班发放，原资料的共享范围不变。</small>
      </section>
      <section className="qa-col qa-ticket">
        <div className="qa-scroll">
          <div className="qa-row">
            <span>发放确认</span>
            <Send />
          </div>
          <h2>{draft.title}</h2>
          <p>
            {draft.courseName}　·　{sourceLabel(draft.taskOrigin)}　·　{draft.category}　·　
            {draft.questions.length} 题
          </p>
          <dl>
            {[
              ['截止时间', draft.deadline],
              ['作答时长', draft.durationLabel],
              ['选做拓展', draft.enableExtension ? '每题 3 问' : '未开启'],
            ].map(([name, value]) => (
              <div key={name} className="qa-row">
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>接收班级</h3>
          {selected.map((c) => (
            <div key={c.id} className="qa-row">
              <span>{c.name}</span>
              <span>{c.studentCount} 人</span>
            </div>
          ))}
          {!selected.length && <small>请先选择接收班级</small>}
        </div>
        {block && <p className="qa-error">{block}</p>}
        <button disabled={!selected.length || !!block} onClick={send} className="cu-btn main">
          <Send />
          确认发放 · {selected.length} 班 {total} 人
        </button>
      </section>
    </div>
  );
}
