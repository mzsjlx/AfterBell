import { useEffect, useState } from 'react';
import { ChevronRight, ArrowDown, ArrowUp, FilePenLine, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { requestKey, RequestFailure } from './auth';
import { errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import type { Paper, PaperSource, TeacherQuestion } from './paper-api';
import { PaperSheet, PaperSteps, PaperSummary, PaperTop, QuestionHead, QuestionBody, AppearanceLink, Jump } from './MobilePaperUI';
import { MobilePaperSettings, type Counts } from './MobilePaperSettings';
import { useMobileViewport } from './mobile-navigation';
import { duration, kinds, paperTypes, points, sourceNames, localDeadline, toISO, tomorrow, type PaperType, type TeacherProps } from './teacher-paper';
import type { MaterialItem } from './material-api';
import { PaperSources } from './PaperSources';
import { PaperReview, QuestionJump } from './PaperReview';

function blank(): TeacherQuestion {
  return { id: requestKey(), kind: 'text', points: 10, prompt: '', answer: '', options: [], parts: [], rubric: '', extension: '' };
}

type EditorProps = {
  q: TeacherQuestion; index: number; count: number; extension: boolean;
  update: (patch: Partial<TeacherQuestion>) => void; move: (delta: number) => void; remove: () => void;
};

function QuestionEditor({ q, index, count, extension, update, move, remove }: EditorProps) {
  const prefix = '第 ' + (index + 1) + ' 题';
  const choice = q.kind === 'choice';
  const entries = choice ? q.options : q.parts;
  const label = choice ? '选项' : '小问';
  function setEntries(values: string[]) {
    if (!choice) return update({ parts: values });
    // A changed/deleted option must never silently turn a different answer into the key.
    update({ options: values, answer: values.includes(q.answer) ? q.answer : '' });
  }
  return <section className="mat-panel" id={'tp-question-' + q.id} tabIndex={-1}>
    <div className="mat-actions">
      <strong className="mat-label">{prefix}</strong>
      <button type="button" className="tp-icon" aria-label={'上移' + prefix} disabled={!index} onClick={() => move(-1)}>
        <ArrowUp size={18} /></button>
      <button type="button" className="tp-icon" aria-label={'下移' + prefix} disabled={index + 1 === count} onClick={() => move(1)}>
        <ArrowDown size={18} /></button>
      <button type="button" className="tp-icon mat-danger" aria-label={'删除' + prefix}
        onClick={() => {
          const filled = [q.prompt, q.answer, q.chapter, q.knowledge, q.rubric, q.extension, ...q.parts, ...q.options].some(Boolean);
          if (!filled || window.confirm('确认删除' + prefix + '？')) remove();
        }}>
        <Trash2 size={17} /></button>
    </div>
    <div className="mat-pair">
      <label className="mat-field">题型
        <select value={q.kind} aria-label={prefix + '题型'} onChange={e => {
          const kind = e.target.value as TeacherQuestion['kind'];
          if ((q.parts.some(Boolean) || q.options.some(Boolean) || kind === 'choice' && q.answer)
            && !window.confirm('切换题型会移除原有小问、选项或不兼容的答案，确认切换？')) return;
          update({ kind, options: kind === 'choice' ? ['', ''] : [], parts: [], answer: choice || kind === 'choice' ? '' : q.answer });
        }}>
          {Object.entries(kinds).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <label className="mat-field">分值
        <input type="number" aria-label={prefix + '分值'} value={q.points || ''} required min={1} max={100}
          onChange={e => update({ points: Number(e.target.value) })} />
      </label>
    </div>
    <label className="mat-field">题干
      <textarea aria-label={prefix + '题干'} rows={3} value={q.prompt} maxLength={2000} required
        onChange={e => update({ prompt: e.target.value })} />
    </label>
    {q.kind !== 'blank' && <>
      {entries.map((value, i) => {
        const name = label + ' ' + (choice ? String.fromCharCode(65 + i) : i + 1);
        return <div key={i} className="tp-entry">
          <label className="mat-field">{name}
            <input required maxLength={500} value={value} aria-label={prefix + name}
              onChange={e => setEntries(entries.map((v, j) => j === i ? e.target.value : v))} />
          </label>
          <button type="button" aria-label={'移除' + prefix + name} disabled={choice && entries.length <= 2}
            onClick={() => setEntries(entries.filter((_, j) => j !== i))}><X size={16} /></button>
        </div>;
      })}
      <button type="button" className="mat-link" aria-label={prefix + '添加' + label}
        disabled={entries.length >= (choice ? 8 : 12)} onClick={() => setEntries([...entries, ''])}>
        <Plus size={16} />添加{label}</button>
    </>}
    <label className="mat-field">标准答案
      {choice ? <select value={q.answer} aria-label={prefix + '标准答案'} required onChange={e => update({ answer: e.target.value })}>
        <option value="">选择正确选项</option>
        {q.options.map((o, i) => <option disabled={!o.trim()} key={i} value={o}>{String.fromCharCode(65 + i)}. {o}</option>)}
      </select> : <textarea required rows={2} value={q.answer} maxLength={2000} aria-label={prefix + '标准答案'}
        onChange={e => update({ answer: e.target.value })} />}
    </label>
    <div className="mat-pair">
      <label className="mat-field">章节
        <input value={q.chapter || ''} maxLength={80} aria-label={prefix + '章节'}
          placeholder="选填" onChange={e => update({ chapter: e.target.value })} />
      </label>
      <label className="mat-field">知识点
        <input value={q.knowledge || ''} maxLength={80} aria-label={prefix + '知识点'}
          placeholder="选填" onChange={e => update({ knowledge: e.target.value })} />
      </label>
    </div>
    <label className="mat-field">题图
      <select aria-label={prefix+'题图'} value={q.diagram || ''} onChange={e=>update({diagram:e.target.value?'rc':undefined})}>
        <option value="">无</option><option value="rc">一阶 RC 串联电路</option>
      </select>
    </label>
    <label className="mat-field">评分标准
      <textarea rows={2} value={q.rubric} maxLength={2000} aria-label={prefix + '评分标准'}
        onChange={e => update({ rubric: e.target.value })} />
    </label>
    {extension && <label className="mat-field">选做拓展
      <textarea rows={2} value={q.extension} maxLength={2000} aria-label={prefix + '选做拓展'}
        placeholder="交卷后开放，留空则本题无拓展" onChange={e => update({ extension: e.target.value })} />
    </label>}
  </section>;
}

type Props = TeacherProps & { saved?: Paper; done: (paper: Paper, choose?: boolean) => void };

function byKind(list:TeacherQuestion[]) {
  const counts: Counts = {choice:0, blank:0, text:0};
  for (const q of list) counts[q.kind]++;
  return counts;
}

function Editor(props: Props) {
  const { saved, done, auth, route, back, onAppearance } = props;
  const mobile = useMobileViewport();
  const [generated, setGenerated] = useState(false);
  const [settings, configure] = useState(!saved);
  const [editing, open] = useState<string>();
  const [paperType,setType] = useState<PaperType>(saved?.paperType || 'homework');
  const [due,setDue] = useState(() => saved ? (saved.defaultDueAt ? localDeadline(saved.defaultDueAt) : '') :
    mobile ? tomorrow(new Date().toISOString()).slice(0,10)+'T23:59' : '');
  const [counts,setCounts] = useState<Counts>(() => saved ? byKind(saved.questions) : {choice:3,blank:1,text:1});
  const total = counts.choice + counts.blank + counts.text;
  const { saving, write } = useMutation(auth);
  const [lessonId, link] = useState(saved ? saved.lessonId || undefined : route.lessonId);
  const [materials, select] = useState(saved?.materials || route.selected || []);
  const library = useAcademic<{items:MaterialItem[]}>(auth, '/materials/quiz', {items:materials}, mobile && !!materials.length);
  const names = materials.length ? library.data?.items : undefined;
  const source: PaperSource = lessonId ? 'lesson' : materials.length ? 'materials' : 'manual';
  const [questions, change] = useState<TeacherQuestion[]>(saved?.questions || []);
  const [title, setTitle] = useState(saved?.title || '');
  const [focus, setFocus] = useState(saved?.focus || '');
  const [minutes, setMinutes] = useState(String(saved?.minutes || 0));
  const [count, setCount] = useState(String(saved?.count || 3));
  const [extension, enable] = useState(saved?.extension || false);
  const [dirty, mark] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, report] = useState('');
  const warning = '试卷尚未保存，确认放弃本次编辑并离开？';
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const touch = () => { mark(true); report(''); };
  const edit = (items: TeacherQuestion[]) => {
    if (items.length !== questions.length || items.some((q,i)=>q.kind!==questions[i].kind)) setCounts(byKind(items));
    change(items); touch();
    if (!items.length) { configure(true); open(undefined); }
  };
  const fail = (message: string) => { report(message); if (!mobile) auth.notify(message); };
  const base = { source, title: title.trim(), focus, materials, lessonId, extension };
  function generate() {
    const size = mobile ? total : Number(count);
    if (!title.trim()) return fail('请先填写试卷标题。');
    if (!Number.isInteger(size) || size < 1 || size > 50) return fail('生成题量应为 1 至 50 的整数。');
    if (questions.length && !window.confirm('重新生成将替换本页全部题目和答案，确认继续？')) return;
    write<{ questions: TeacherQuestion[] }>('/papers/generate', { ...base, count:size, counts:mobile ? counts : undefined },
      reply => { setGenerated(true); edit(reply.questions); configure(false); open(undefined); window.scrollTo(0,0); }, error => fail(errorText(error)));
  }
  function save(choose = false) {
    if (saved && !dirty) return done(saved,choose);
    if (due && !toISO(due)) return fail('请核对默认截止时间。');
    if (!Number.isInteger(+minutes) || +minutes<0 || +minutes>1440) {
      if (mobile) configure(true);
      return fail('作答时长应为 0 至 1440 分钟。');
    }
    if (!title.trim()) return fail('请填写试卷标题。');
    if (!questions.length) return fail('请至少添加一道题。');
    if (extension && !questions.some(q => q.extension.trim())) {
      if (mobile) open(questions[0].id);
      return fail('请为至少一道题填写选做拓展。');
    }
    for (const [index, q] of questions.entries()) {
      function invalid(message:string) {
        if (mobile) open(q.id);
        fail('第 ' + (index + 1) + ' 题' + message);
      }
      if (!Number.isInteger(q.points) || q.points<1 || q.points>100) return invalid('的分值应为 1 至 100 的整数。');
      if (!q.prompt.trim() || !q.answer.trim()) return invalid('的题干和标准答案不能为空。');
      if (q.parts.some(v => !v.trim())) return invalid('的小问不能为空。');
      const options = q.options.map(v => v.trim());
      if (options.includes('') || new Set(options).size !== options.length) return invalid('的选项不能为空或重复。');
    }
    if (stale && !window.confirm('题库已更新。将本次编辑另存为独立试卷，保留原卷及其最新版本？')) return;
    write<Paper>('/papers/save', { ...base, questions, minutes: Number(minutes), paperType, defaultDueAt:due ? toISO(due) : null,
      paperId: stale ? undefined : saved?.paperId, revision: stale ? 0 : saved?.revision || 0 }, result => done(result,choose), error => {
      if (saved && error instanceof RequestFailure && error.code === 'PAPER_CONFLICT') {
        setStale(true);
        return fail('题库已更新。本次编辑仍在，可另存为新试卷。');
      }
      fail(errorText(error));
    });
  }
  const toggleExtension = () => {
    if (extension && questions.some(q => q.extension.trim()) &&
      !window.confirm('关闭后保存的新版本将不含拓展题，确认关闭？')) return;
    enable(!extension); touch();
  };
  function questionEditor(q: TeacherQuestion, index:number) {
    return <QuestionEditor key={q.id} {...{ q, index, extension }} count={questions.length}
      update={patch => edit(questions.map(item => item.id === q.id ? { ...item, ...patch } : item))}
      remove={() => { open(undefined); edit(questions.filter(item => item.id !== q.id)); }}
      move={delta => {
        const next = [...questions];
        next.splice(index, 1); next.splice(index + delta, 0, q); edit(next);
      }} />;
  }
  if (mobile) {
    const selected = questions.find(q=>q.id===editing);
    const add = () => {
      const q = blank();
      edit([...questions,q]); configure(false); open(q.id);
    };
    const show = () => { configure(true); report(''); };
    const close = () => { if (questions.length) configure(false); else back(); };
    const rename = (value:string) => { setTitle(value); touch(); };
    return <div data-paper-leave={dirty ? warning : undefined}>
      {!!questions.length && <div className="mp-page">
        <PaperTop title="题目与答案过目" back={back} disabled={saving}
          right={<button className="mp-chip" type="button" disabled={saving} onClick={generate}>
            <RefreshCw size={14}/>换一版</button>}/>
        <PaperSteps active={2} settings={saving?undefined:show}/>
        <fieldset className="mp-form" disabled={saving}>
          <PaperSummary eyebrow={[sourceNames[source],paperTypes[paperType],questions.length+' 题'].join(' · ')}
            title={title} onTitle={rename}
            meta={(due ? due.replace('T',' ')+' 截止 · ' : '')+duration(+minutes)}>
            {!!names?.length && <p>选自 {names[0].title}{names.length>1 && ' 等 '+names.length+' 份资料'}</p>}
          </PaperSummary>
          <div className="mp-questions">
            {questions.map((q,i)=><article key={q.id} id={editing===q.id ? undefined : 'tp-question-'+q.id} tabIndex={-1}>
              <QuestionHead q={q} i={i}>
                <button type="button" aria-label={'编辑第 '+(i+1)+' 题'} onClick={()=>{open(q.id);report('');}}>编辑</button>
                <button type="button" aria-label={'移除第 '+(i+1)+' 题'} onClick={()=>{
                  if(window.confirm('确认移除第 '+(i+1)+' 题？')) edit(questions.filter(item=>item!==q));
                }}>移除</button>
              </QuestionHead>
              <QuestionBody q={q} extension={extension}/>
            </article>)}
          </div>
          <div className="mp-details">{questions.length} 题 · {points(questions)} 分{generated && ' · 本地模板，请逐题核对'}</div>
          <div className="mp-tools">
            <button type="button" onClick={show}>命题设置</button>
            <button type="button" disabled={questions.length>=50} onClick={add}><Plus size={15}/>添加题目</button>
            <Jump questions={questions}/>
            <button type="button" disabled={!dirty} onClick={()=>save()}>{stale?'另存为新试卷':'保存试卷'}</button>
            <AppearanceLink onAppearance={onAppearance}/>
            <button type="button" onClick={back}>返回来源</button>
          </div>
          <div className="mp-bottom">
            {error && <p role="alert" className="ls-warning">{error}</p>}
            <button className="mp-primary" type="button" onClick={()=>save(true)}>
              {saving?'正在保存':stale?'另存为新试卷并选班':saved?.assignmentId && !dirty?'返回已发试卷':'选择发放班级'}<ChevronRight size={16}/></button>
          </div>
        </fieldset>
      </div>}
      {(settings || !questions.length) && <MobilePaperSettings {...props}
        {...{counts,setCounts,total,materials,names,lessonId,title,focus,due,minutes,extension,generate}}
        type={paperType} setType={value=>{setType(value);touch();}} setTitle={rename}
        replace={value=>{select(value);touch();}} link={value=>{if(value!==lessonId){link(value);touch();}}}
        setFocus={value=>{setFocus(value);touch();}} setDue={value=>{setDue(value);touch();}}
        setMinutes={value=>{setMinutes(value);touch();}} busy={saving} error={error || library.error || ''}
        toggle={toggleExtension} existing={!!questions.length} dismiss={close} manual={add}/>}
      {selected && <PaperSheet title="编辑题目" kind="mp-edit" dismiss={()=>open(undefined)}>
        {error && <p role="alert" className="ls-warning">{error}</p>}
        {questionEditor(selected,questions.indexOf(selected))}
        <button className="mp-primary" type="button" onClick={()=>open(undefined)}>完成</button>
      </PaperSheet>}
    </div>;
  }
  return <form data-paper-leave={dirty ? warning : undefined} onSubmit={e => { e.preventDefault(); save(); }}>
    <fieldset className="fields" disabled={saving}>
      <section className="mat-panel">
        <div className="mat-actions">
          <strong className="mat-label">{sourceNames[source]}</strong>
          <small>{saved ? '基于第 ' + saved.revision + ' 版编辑' : '新建练习'}</small>
        </div>
        <PaperSources auth={auth} items={materials} groupId={route.groupId} lessonId={lessonId}
          replace={next => { select(next); touch(); }} />
        <label className="mat-field">试卷标题
          <input aria-label="试卷标题" value={title} required maxLength={120} placeholder="输入练习名称"
            onChange={e => { setTitle(e.target.value); touch(); }} />
        </label>
        <div className="mat-pair">
          <label className="mat-field">作答时长（分钟）
            <input type="number" min={0} max={1440} required aria-label="作答时长" value={minutes}
              onChange={e => { setMinutes(e.target.value); touch(); }} />
          </label>
          <label className="mat-field">生成题量
            <input type="number" aria-label="生成题量" min={1} max={50} value={count} onChange={e => setCount(e.target.value)} />
          </label>
        </div>
        <small>时长填 0 表示不限时。截止时间在发放前按班设置。</small>
        <label className="mat-field">命题重点
          <textarea rows={2} aria-label="命题重点" value={focus} maxLength={500}
            onChange={e => { setFocus(e.target.value); touch(); }} />
        </label>
        <label className="ia-check"><input type="checkbox" checked={extension} onChange={toggleExtension} />
          选做拓展</label>
        <small>按课堂题面、资料名称或试卷标题套用本地简答题模板。请逐题审阅并填写标准答案。</small>
        <div className="mat-actions">
          <button type="button" className="mat-action" onClick={generate}>
            <RefreshCw size={16} />{questions.length ? '重新生成' : '生成题目'}</button>
          {!questions.length && <button type="button" className="mat-action mat-primary" onClick={() => { edit([blank()]);configure(false); }}>
            <FilePenLine size={16} />手动命题</button>}
        </div>
      </section>
      {questions.map(questionEditor)}
      {error && <p className="ls-warning" role="alert">{error}</p>}
      <div className="mat-actions tp-footer">
        <strong className="mat-label">{questions.length} 题 · {points(questions)} 分</strong>
        <QuestionJump questions={questions} />
        {!!questions.length && <button type="button" className="mat-action" disabled={questions.length >= 50}
          onClick={() => edit([...questions, blank()])}><Plus size={16} />添加题目</button>}
        <button type="submit" className="mat-action mat-primary" disabled={!questions.length || !dirty}>
          <Save size={16} />{stale ? '另存为新试卷' : '保存试卷'}</button>
      </div>
    </fieldset>
  </form>;
}

function Workspace(props: TeacherProps & { initial?: Paper }) {
  const [paper, setPaper] = useState(props.initial);
  const [editing, toggle] = useState(!paper);
  const [choosing, select] = useState(false);
  return editing || !paper ? <Editor {...props} saved={paper} done={(saved,choose) => { select(!!choose); setPaper(saved); toggle(false); }} /> :
    <PaperReview {...props} initialChoosing={choosing} paper={paper} edit={() => toggle(true)} />;
}

function OpenPaper(props: TeacherProps) {
  const result = useAcademic<Paper>(props.auth, '/papers/paper', { paperId: props.route.paperId });
  const mobile = useMobileViewport();
  if (!result.data && mobile) return <div className="mp-page">
    <PaperTop title="题目与答案过目" back={props.back}/><Pending {...result}/>
  </div>;
  if (!result.data) return <Pending {...result} />;
  return <Workspace {...props} initial={result.data} />;
}

export function PaperComposer(props: TeacherProps) {
  return props.route.paperId ? <OpenPaper {...props} /> : <Workspace {...props} />;
}
