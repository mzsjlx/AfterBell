import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ResourceFile, TaskQuestion, TaskPackage } from '../../types';
import { kinds, kindNames, problem } from '../../services/authoring';
import { modeName } from './QuizSetup';

const num = (i: number) => String(i + 1).padStart(2, '0');
const letter = (i: number) => String.fromCharCode(65 + i);
export function QuizPaper({
  draft: d,
  files,
  index,
  go,
  edit,
  editing,
  change,
  commit,
  discard,
  remove,
  renew,
  next,
  block,
}: {
  draft: TaskPackage;
  files: ResourceFile[];
  index: number;
  go: (n: number) => void;
  edit: (q: TaskQuestion | null) => void;
  editing: TaskQuestion | null;
  change: (d: TaskPackage) => void;
  commit: (q: TaskQuestion) => void;
  discard: () => void;
  remove: () => void;
  renew: () => void;
  next: () => void;
  block: string;
}) {
  const [collapsed, collapse] = useState(false);
  const [reading, read] = useState(false);
  const [file, choose] = useState(0);
  const [rename, toggle] = useState(false);
  const current = useRef<HTMLButtonElement>(null);
  const base = d.questions[index],
    q = editing || base;
  const missing = problem(q, d.enableExtension);
  const original = files[file] || files[0];
  const choice = q.kind === 'choice';
  const label = kindNames[q.kind];
  const changeChoice = (idx: number, options = q.options!) => {
    const value = { ...q, correctIndex: idx, options, referenceAnswer: options[idx] };
    if (editing) edit(value);
    else if (q.explanation && idx !== q.correctIndex) edit(value);
    else commit(value);
  };
  const warn =
    choice && base.explanation && q.correctIndex !== base.correctIndex ? '正确选项已变更，请核对解析。' : '';
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [index, reading, collapsed, !!editing]);
  const jump = (n: number) => {
    go(n);
    if (d.questionSource === 'manual' && problem(d.questions[n], d.enableExtension)) edit(d.questions[n]);
  };
  const invalid = d.questions.findIndex((entry) => problem(entry, d.enableExtension));
  const repeat =
    new Set(d.questions.map((item) => item.prompt.trim()).filter(Boolean)).size <
    d.questions.filter((x) => x.prompt.trim()).length;
  const source = d.questionSource ?? 'model';
  return (
    <>
      <div className="qa-summary qa-row">
        <div>
          {rename ? (
            <input
              aria-label="修改标题"
              autoFocus
              value={d.title}
              onChange={(e) => change({ ...d, title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && d.title.trim()) toggle(false);
              }}
              onBlur={() => {
                if (d.title.trim()) toggle(false);
              }}
            />
          ) : (
            <button onClick={() => toggle(true)} className="qa-link" aria-label="修改标题">
              <h2 title={d.title}>{d.title || '填写标题'}</h2>
              <Pencil />
            </button>
          )}
          <div className="qa-info">
            <small>
              {modeName[source]}　·　{d.category}　·　{d.questions.length} 题　·　{d.deadline} 截止　·　
              {d.durationLabel}
            </small>
            <button aria-pressed={reading} onClick={() => read(!reading)}>
              <FileText />
              {files.length} 份资料
              <ChevronDown />
            </button>
          </div>
        </div>
        <div className="qa-actions">
          <button className="cu-btn" disabled={!!editing || !!block || !d.title.trim()} onClick={renew}>
            <RefreshCw />
            整卷重新生成
          </button>
          <button
            className="cu-btn main"
            disabled={!!editing || !d.title.trim() || !!block}
            onClick={() => (invalid >= 0 ? jump(invalid) : next())}
          >
            {invalid >= 0 ? '完善第 ' + (invalid + 1) + ' 题' : '选择发放班级'}
            <ArrowRight />
          </button>
        </div>
      </div>
      {block && <div className="qa-warn">{block}</div>}
      {repeat && <small className="qa-warn">试卷有相同题干，发放前请复核。</small>}
      <div
        className={
          'qa-paper' +
          (editing ? ' editing' : '') +
          (collapsed ? ' collapsed' : '') +
          (reading && original ? ' reading' : '')
        }
      >
        {reading && original ? (
          <aside className="qa-col qa-read">
            <div className="qa-row">
              <h3>{original.textContent ? '资料原文' : '资料摘要'}</h3>
              <button className="cu-icon" aria-label="关闭资料" onClick={() => read(false)}>
                <X />
              </button>
            </div>
            <select
              aria-label="对照资料"
              value={original.id}
              onChange={(e) => choose(files.findIndex((x) => x.id === e.target.value))}
            >
              {files.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <div className="qa-scroll qa-prose" key={original.id}>
              <h3>{original.name}</h3>
              <p>{original.textContent || original.summary || '暂无摘要'}</p>
            </div>
          </aside>
        ) : (
          !editing && (
            <nav className="qa-col qa-dir" aria-label="题目目录">
              <div className="qa-row">
                <h3>题目目录</h3>
                <button
                  className="cu-icon"
                  onClick={() => collapse(!collapsed)}
                  aria-label={collapsed ? '展开目录' : '收起目录'}
                >
                  {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
                </button>
              </div>
              <div className="qa-scroll">
                {kinds.map(
                  (k) =>
                    d.questions.some((item) => item.kind === k) && (
                      <div key={k}>
                        <small>{kindNames[k]}</small>
                        {d.questions.map(
                          (item, i) =>
                            item.kind === k && (
                              <button
                                key={item.id}
                                ref={i === index ? current : undefined}
                                title={item.prompt}
                                aria-label={'第 ' + (i + 1) + ' 题'}
                                aria-current={i === index ? 'step' : undefined}
                                onClick={() => jump(i)}
                              >
                                {num(i)}
                                <span>{item.prompt || '待填写'}</span>
                                {problem(item, d.enableExtension) && <i />}
                              </button>
                            ),
                        )}
                      </div>
                    ),
                )}
              </div>
            </nav>
          )
        )}
        <section className="qa-col qa-question" key={q.id}>
          <div className="qa-row">
            <h3>
              <strong>{num(index)}</strong>
              {label}
            </h3>
            {editing ? (
              <button className="qa-link" onClick={discard}>
                取消编辑
              </button>
            ) : (
              <div className="qa-actions">
                <button className="qa-link" onClick={() => edit(q)}>
                  <Pencil />
                  编辑
                </button>
                <button className="qa-link" onClick={remove} disabled={d.questions.length <= 1}>
                  <Trash2 />
                  移除
                </button>
              </div>
            )}
          </div>
          <div className="qa-scroll">
            {editing ? (
              <textarea
                aria-label="题干"
                placeholder="填写题干"
                autoFocus
                value={q.prompt}
                onChange={(e) => edit({ ...q, prompt: e.target.value })}
                rows={5}
              />
            ) : (
              <p className="qa-prompt">{q.prompt || '待填写题干'}</p>
            )}
            {q.options?.map((o, i) => (
              <div key={i} className="qa-option">
                <button
                  aria-label={'设为正确答案 ' + letter(i)}
                  aria-pressed={q.correctIndex === i}
                  onClick={() => changeChoice(i)}
                >
                  {letter(i)}
                </button>
                {editing ? (
                  <textarea
                    aria-label={'选项 ' + letter(i)}
                    rows={1}
                    value={o}
                    onChange={(e) => {
                      const options = q.options!.map((s, j) => (i === j ? e.target.value : s));
                      if (q.correctIndex === undefined) edit({ ...q, options });
                      else changeChoice(q.correctIndex, options);
                    }}
                  />
                ) : (
                  <p>{o}</p>
                )}
              </div>
            ))}
          </div>
          {editing ? (
            <footer className="qa-actions">
              <small className="qa-error">{missing || warn}</small>
              <button className="cu-btn main" disabled={!!missing} onClick={() => commit(q)}>
                <Check />
                完成编辑
              </button>
            </footer>
          ) : (
            <footer className="qa-row">
              <button className="qa-link" disabled={!index} onClick={() => jump(index - 1)}>
                <ChevronLeft />
                上一题
              </button>
              <small>
                {index + 1} / {d.questions.length}
              </small>
              <button
                className="qa-link"
                disabled={index === d.questions.length - 1}
                onClick={() => jump(index + 1)}
              >
                下一题
                <ChevronRight />
              </button>
            </footer>
          )}
        </section>
        <aside className="qa-col qa-answer" key={'answer' + q.id}>
          <div className="qa-row">
            <h3>标准答案</h3>
            {choice && <strong>{q.correctIndex === undefined ? '—' : letter(q.correctIndex)}</strong>}
          </div>
          <div className="qa-scroll">
            {choice ? (
              <p>{q.correctIndex === undefined ? '点击选项标号指定答案' : q.options?.[q.correctIndex]}</p>
            ) : editing ? (
              <textarea
                rows={5}
                aria-label="标准答案"
                value={q.referenceAnswer || ''}
                onChange={(e) => edit({ ...q, referenceAnswer: e.target.value })}
              />
            ) : (
              <p>{q.referenceAnswer || '待填写'}</p>
            )}
            {(editing || q.explanation) && (
              <div className="qa-explain">
                <h3>{choice ? '解析' : '评分要点'}</h3>
                {editing ? (
                  <textarea
                    rows={4}
                    placeholder="选填"
                    aria-label={choice ? '解析' : '评分要点'}
                    value={q.explanation || ''}
                    onChange={(e) => edit({ ...q, explanation: e.target.value })}
                  />
                ) : (
                  <p>{q.explanation}</p>
                )}
              </div>
            )}
            {d.enableExtension && (
              <details open>
                <summary>选做拓展　·　3 问</summary>
                {q.extensions?.map((ext, i) => (
                  <div key={i}>
                    <b>{i + 1}</b>
                    {editing && source === 'manual' ? (
                      <textarea
                        rows={2}
                        aria-label={'拓展问题 ' + (i + 1)}
                        value={ext}
                        onChange={(e) =>
                          edit({
                            ...q,
                            extensions: q.extensions?.map((s, j) => (j === i ? e.target.value : s)),
                          })
                        }
                      />
                    ) : (
                      <p>{ext}</p>
                    )}
                  </div>
                ))}
              </details>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
