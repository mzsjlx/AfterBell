import { useLayoutEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen, SwatchBook } from 'lucide-react';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Paper } from './paper-api';
import { duration, kinds, points, sourceNames, typeSuffix } from './teacher-paper';

const sequence = (index: number) => String(index + 1).padStart(2, '0');

export function DesktopPaperBar({ back, parent, title, onAppearance, children }: {
  back?: () => void; parent: string; title: string; onAppearance?: () => void; children?: ReactNode;
}) {
  return <header className="pcrl-bar">
    <button type="button" aria-label="返回" onClick={back} disabled={!back}>{parent}</button>
    <span aria-hidden="true">/</span>
    <h1>{title}</h1>
    {children}
    {onAppearance && <button type="button" aria-label="切换外观" title="切换外观" onClick={onAppearance}>
      <SwatchBook size={18}/></button>}
  </header>;
}

// The same reader can inspect a saved version, a frozen assignment or a batch
// before publication. The caller supplies the actions allowed in that context.
export function DesktopPaperPreview({ paper, original, back, backLabel, onAppearance, children }: {
  paper: Paper; original?: boolean; back: () => void; backLabel: string; onAppearance?: () => void; children?: ReactNode;
}) {
  const [active, select] = useState(0);
  const [slim, collapse] = useState<boolean>();
  const [reading, read] = useState(false);
  const { questions, focus } = paper;
  const index = Math.min(active, questions.length - 1);
  const question = questions[index];
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector('.pcrl-directory [aria-current]')?.scrollIntoView({block:'nearest'});
  }, [index]);
  if (!question) return <button type="button" onClick={back}>{backLabel}</button>;
  // A frozen version must never fetch today's text from the material library.
  // As in the editor, the final paragraph is the question in reading mode.
  const paragraphs = question.prompt.split(/\n\s*\n/);
  const canRead = paragraphs.length > 1;
  const split = reading && canRead;
  const collapsed = slim ?? split;
  const prompt = split ? paragraphs.pop()! : question.prompt;
  const [headline, ...body] = prompt.split('\n');
  const heading = paragraphs.length > 1 && paragraphs[0].length <= 40;
  return <div className="pcrl-preview" data-compact={collapsed} data-split={split}>
    <DesktopPaperBar parent={original ? '发放详情' : backLabel === '返回发放' ? '确认发放' : '出题审阅'}
      title="原题预览" back={back} onAppearance={onAppearance}/>
    <div className="pcrl-grid">
      <section className="pcrl-contents">
        <div className="pcrl-heading">
          {!collapsed && <h2>题目目录</h2>}
          <button type="button" aria-label={collapsed ? '展开题目目录' : '收起题目目录'}
            aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
          </button>
        </div>
        <div role="navigation" className="pcrl-directory" aria-label="题目目录">
          {questions.map((q,i) => <button key={q.id} type="button" aria-label={'第 ' + (i + 1) + ' 题'}
            aria-current={i === index ? 'true' : undefined} title={kinds[q.kind] + ' · ' + q.prompt}
            onClick={() => select(i)}><span>{sequence(i)}</span>{!collapsed && kinds[q.kind]}</button>)}
        </div>
        {!collapsed && <div className="pcrl-paper-info">
          <b>{paper.title}</b>
          <small>{sourceNames[paper.source]}{typeSuffix(paper.paperType)} · 第 {paper.revision} 版</small>
          <small>{paper.count} 题 · 满分 {points(questions)} 分 · {duration(paper.minutes)}</small>
          {!!paper.materials.length && <small>{paper.materials.length} 份资料</small>}
          {paper.extension && <small>交卷后可做拓展</small>}
          <small>{original ? '已发放 · 只读' : paper.assignmentId ? '已发放，编辑后将另存新版本' : '已保存至题库，尚未发放'}</small>
          {focus && <details><summary>命题重点</summary><p>{focus}</p></details>}
        </div>}
      </section>
      {split && <section className="pcrl-passage" key={'source-' + question.id}>
        <small>阅读材料</small>
        <h2>{heading ? paragraphs[0] : paper.title}</h2>
        {paragraphs.slice(heading ? 1 : 0).map((part,i) => <p key={i}>{part}</p>)}
        <div className="pcrl-illustration" aria-hidden="true"/>
      </section>}
      <article key={question.id} className="pcrl-reading" aria-live="polite">
        <div className="pcrl-heading">
          <h2>{sequence(index)}　{kinds[question.kind]}</h2>
          <small>{question.points} 分</small>
          {canRead && <button type="button" onClick={() => { read(!reading); collapse(undefined); }}>
            {split ? '退出阅读' : '阅读模式'}</button>}
          <span className="pcrl-badge">{original ? '已发原题' : '预览'}</span>
        </div>
        <h3>{headline}</h3>
        {!!body.length && <p>{body.join('\n')}</p>}
        {question.diagram === 'rc' && <SeriesRC/>}
        {question.options.map((option,i) => <p key={i}>{String.fromCharCode(65 + i)}. {option}</p>)}
        {question.parts.map((part,i) => <p key={i}>（{i + 1}）{part}</p>)}
        <section>
          <h4>参考答案</h4>
          <p>{question.answer}</p>
          {question.rubric && <div className="pcrl-rubric"><b>评分标准</b><p>{question.rubric}</p></div>}
          {paper.extension && question.extension && <><h4>选做拓展</h4><p>{question.extension}</p></>}
          {question.chapter && <p><b>章节</b>　{question.chapter}</p>}
          {question.knowledge && <p><b>知识点</b>　{question.knowledge}</p>}
        </section>
      </article>
    </div>
    <footer className="pcrl-footer">
      <button type="button" className="pcrl-back" onClick={back}>{backLabel}</button>
      {questions.length > 1 && <div className="pcrl-pager">
        <button type="button" aria-label="上一题" disabled={!index} onClick={() => select(index-1)}><ChevronLeft size={17}/></button>
        <select aria-label="跳转到题目" value={question.id} onChange={e => select(questions.findIndex(q => q.id === e.target.value))}>
          {questions.map((q,i) => <option key={q.id} value={q.id}>第 {i+1} 题 · {kinds[q.kind]}</option>)}
        </select>
        <button type="button" aria-label="下一题" disabled={index === questions.length - 1}
          onClick={() => select(index+1)}><ChevronRight size={17}/></button>
      </div>}
      <span className="pcrl-spacer"/>
      {children}
    </footer>
  </div>;
}
