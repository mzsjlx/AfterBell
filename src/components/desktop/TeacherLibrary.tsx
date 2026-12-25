import { useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Copy, FilePlus2, FolderClosed, Plus, Rabbit, X } from 'lucide-react';
import {
  TEACHER_MATERIAL_GROUPS,
  type AppState,
  type ClassGroup,
  type ResourceFile,
  type ResourceFileType,
  type TeacherMaterialGroup,
} from '../../types';
import { materialFormat, sharedWith } from '../../services/materialLibrary';
import {
  createCourseFile,
  PRESET_LESSONS,
  detectFileTypeFromName,
  formatBytesLabel,
} from '../../services/courseUpload';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { Cover, DownloadButton, Empty, Find, matches, Trail, usePager, WindowPane } from './CourseUI';

export type LibraryActions = {
  grant?: (id: string, classId: string, on: boolean) => void;
  mount: (id: string, on: boolean) => void;
  upload: (file: ResourceFile) => void;
  ask: (text: string) => void;
};
type Props = LibraryActions & {
  state: AppState;
  cls?: ClassGroup;
  initialId?: string;
  open: (v: TeacherHomeView) => void;
  back: () => void;
  root: () => void;
};
const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
const formats: [ResourceFileType, string][] = [
  ['PPT', 'PPTX'],
  ['PDF', 'PDF'],
  ['DOC', 'DOCX'],
  ['实践案例', 'XLSX'],
  ['演示视频', 'MP4'],
  ['MD', 'MD'],
  ['其他', '其他'],
];

function ClassList({
  classes,
  ids,
  change,
}: {
  classes: ClassGroup[];
  ids: string[];
  change: (id: string) => void;
}) {
  const [q, search] = useState('');
  const [selected, only] = useState(false);
  const large = classes.length > 5;
  const visible = classes.filter((c) => !large || ((!selected || ids.includes(c.id)) && matches(q, c.name)));
  return (
    <div className="cu-classlist">
      {large && (
        <div className="cu-section">
          <Find value={q} label="查找班级" change={search} />
          <button type="button" aria-pressed={selected} onClick={() => only(!selected)}>
            只看已选
          </button>
        </div>
      )}
      {visible.map((c) => (
        <label key={c.id}>
          <input type="checkbox" checked={ids.includes(c.id)} onChange={() => change(c.id)} />
          {c.name}
        </label>
      ))}
      {!visible.length && <small>暂无匹配班级</small>}
    </div>
  );
}

function Knowledge({ on, change }: { on: boolean; change: () => void }) {
  return (
    <button
      className="cu-switch"
      type="button"
      role="switch"
      aria-label="加入小铃知识库"
      aria-checked={on}
      onClick={change}
    >
      <Rabbit />
      加入小铃知识库
      <i />
    </button>
  );
}

export function UploadForm({
  state,
  cls,
  group,
  close,
  done,
}: {
  state: AppState;
  cls?: ClassGroup;
  group: TeacherMaterialGroup;
  close: () => void;
  done: (r: ResourceFile) => void;
}) {
  const [category, categorySet] = useState(group);
  const [ids, pick] = useState(group === '私人草稿' ? [] : cls ? [cls.id] : state.classes.map((c) => c.id));
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<ResourceFileType>('PPT');
  const [name, rename] = useState('');
  const current = cls || state.classes[0];
  const next = current?.nextLesson.split('·').slice(1).join('·').trim();
  const session = state.liveSession;
  const suggestions = Array.from(
    new Set([
      session?.active && (!cls || session.classId === cls.id) ? session.lessonTitle : '',
      next,
      ...state.resources.filter((r) => r.materialGroup === '课堂课件').map((r) => r.lessonTitle),
      ...(state.opsConfig.courseTitle === '电路原理' ? PRESET_LESSONS.map((l) => l.lessonTitle) : []),
    ])
  ).filter((l): l is string => !!l);
  const [lesson, setLesson] = useState(suggestions[0] || '');
  const [mounted, mount] = useState(true);
  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const audience = state.classes.filter((c) => ids.includes(c.id)).map((c) => c.id);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    const number = lesson.match(/第\s*(\d+)\s*[讲章]/)?.[1];
    const chapter =
      state.resources.find((r) => r.lessonTitle === lesson)?.chapter ||
      (number ? '第 ' + number + ' 章' : state.opsConfig.courseTitle);
    setBusy(true);
    fail(false);
    try {
      const created = await createCourseFile(state, {
        file,
        name,
        format,
        chapter,
        lesson,
        group: category,
        classIds: audience,
        mounted,
      });
      done(created);
    } catch {
      fail(true);
      setBusy(false);
    }
  }
  return (
    <WindowPane title="上传资料" side busy={busy} close={close}>
      <form onSubmit={save} className="cu-upload">
        <fieldset disabled={busy} className="cu-scroll">
          <input
            hidden
            ref={input}
            type="file"
            aria-label="本机文件"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (!name.trim() || name === file?.name.replace(/\.[^.]+$/, ''))
                rename(f.name.replace(/\.[^.]+$/, ''));
              setFormat(detectFileTypeFromName(f.name));
              setFile(f);
              fail(false);
              e.target.value = '';
            }}
          />
          <button type="button" className="cu-pick" onClick={() => input.current?.click()}>
            <FilePlus2 />
            <span>
              {file?.name || '课件或文档'}
              <small>{file ? formatBytesLabel(file.size) : 'PDF · PPTX · DOCX · XLSX · MP4'}</small>
            </span>
            <b>{file ? '重新选择' : '选择文件'}</b>
          </button>
          <label>
            资料名称
            <input
              required
              value={name}
              placeholder="填写资料名称"
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label>
            资料分类
            <select
              value={category}
              onChange={(e) => {
                const v = e.target.value as TeacherMaterialGroup;
                categorySet(v);
                if (v === '私人草稿') pick([]);
              }}
            >
              {TEACHER_MATERIAL_GROUPS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          {category === '课堂课件' && (
            <label>
              关联课次
              <input list="cu-lessons" value={lesson} onChange={(e) => setLesson(e.target.value)} />
              <datalist id="cu-lessons">
                {suggestions.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </label>
          )}
          <label>
            文件格式
            <select value={format} onChange={(e) => setFormat(e.target.value as ResourceFileType)}>
              {formats.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="cu-section">
            <h3>下发班级</h3>
            <small className="cu-end">
              已选 {audience.length} / {state.classes.length}
            </small>
          </div>
          <ClassList classes={state.classes} ids={audience} change={(id) => pick(toggle(ids, id))} />
          <Knowledge on={mounted} change={() => mount(!mounted)} />
        </fieldset>
        {error && <p role="alert">文件未保存，请检查本机存储后重试。</p>}
        <footer>
          <button className="cu-btn" type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="cu-btn main" type="submit" disabled={busy || !name.trim()}>
            {busy
              ? '保存中…'
              : error
                ? '重试'
                : audience.length
                  ? (file ? '上传' : '保存') + '并下发 ' + audience.length + ' 个班'
                  : '仅保存到我的资料'}
          </button>
        </footer>
      </form>
    </WindowPane>
  );
}

export function TeacherLibrary({
  state,
  cls,
  initialId,
  open,
  back,
  root,
  upload,
  mount,
  grant,
  ask,
}: Props) {
  const [category, filter] = useState<'全部资料' | TeacherMaterialGroup>('全部资料');
  const [byCategory, groupBy] = useState(false);
  const [q, search] = useState('');
  const [id, select] = useState(initialId || '');
  const [multi, mode] = useState(false);
  const [ids, pick] = useState<string[]>([]);
  const [folded, fold] = useState<string[]>([]);
  const [showUpload, show] = useState(false);
  const [saved, notify] = useState('');
  const files = state.resources.filter((r) => !cls || sharedWith(r, 'class', cls.id));
  const rows = files.filter(
    (r) =>
      (category === '全部资料' || (r.materialGroup || '课堂课件') === category) &&
      matches(q, r.name, r.materialGroup, r.chapter, r.lessonTitle, state.opsConfig.courseTitle)
  );
  const groups = new Map<string, ResourceFile[]>();
  for (const r of rows) {
    const key = cls
      ? byCategory
        ? r.materialGroup || '课堂课件'
        : r.lessonTitle || r.chapter || '平时补充'
      : r.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  const keys = Array.from(groups.keys());
  const { go, page, items, controls } = usePager(keys, 6, keys.indexOf(initialId || ''));
  const pageFiles = items.flatMap((k) => groups.get(k)!);
  const file = pageFiles.find((f) => f.id === id) || (!cls ? pageFiles[0] : undefined);
  const shared = file ? state.classes.filter((c) => sharedWith(file, 'class', c.id)).map((c) => c.id) : [];
  const selected = ids.map((key) => files.find((f) => f.id === key)).filter((r) => !!r);
  const full = pageFiles.length > 0 && pageFiles.every((f) => ids.includes(f.id));
  const allClosed = keys.every((k) => folded.includes(k));
  const quiz = (sources: ResourceFile[]) =>
    open({ level: 'quiz_setup', ids: sources.map((f) => f.id), classId: cls?.id || '' });
  function reset() {
    select('');
    go(0);
  }
  function create(r: ResourceFile) {
    upload(r);
    show(false);
    mode(false);
    pick([]);
    search('');
    filter('全部资料');
    select(r.id);
    go(0);
    fold([]);
    const count = r.grants?.length || 0;
    const text = count ? '已保存并下发至 ' + count + ' 个班' : '已保存到我的资料';
    notify(text);
    window.setTimeout(() => notify(''), 3400);
  }
  const preview = !!file && !multi;
  return (
    <>
      {cls && <Trail back={back} items={[['我的课程', root], [cls.name, back], ['课程资料']]} />}
      <header className={'cu-head' + (cls ? ' small' : '')}>
        <h1>{cls ? '课程资料' : '我的资料'}</h1>
        <small>
          {cls ? '已同步 ' : ''}
          {files.length} 份
        </small>
        <Find
          label="搜索资料、章节或课程"
          value={q}
          change={(v) => {
            search(v);
            reset();
          }}
        />
        <button
          className="cu-btn"
          onClick={() => {
            mode(!multi);
            pick([]);
          }}
        >
          <Copy />
          {multi ? '退出多选' : cls ? '合并出题' : '多选'}
        </button>
        {!multi && (
          <button className="cu-btn main" onClick={() => show(true)}>
            <Plus />
            上传资料
          </button>
        )}
      </header>
      {saved && (
        <div className="cu-toast" role="status">
          {saved}
        </div>
      )}
      <div className="cu-bar">
        {cls ? (
          <>
            <div className="cu-tabs">
              {['按课次进度', '按资料类别'].map((s, i) => (
                <button
                  key={s}
                  aria-pressed={byCategory === !!i}
                  onClick={() => {
                    groupBy(!!i);
                    fold([]);
                    reset();
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <button disabled={!keys.length} className="cu-end" onClick={() => fold(allClosed ? [] : keys)}>
              {allClosed ? '全部展开' : '全部收起'}
            </button>
          </>
        ) : (
          <div className="cu-tabs wide">
            {(['全部资料', ...TEACHER_MATERIAL_GROUPS] as const).map((g) => (
              <button
                key={g}
                aria-pressed={category === g}
                onClick={() => {
                  filter(g);
                  reset();
                }}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={'cu-split' + (!multi && !preview ? ' full' : '')}>
        <div className="cu-list">
          {multi ? (
            <div className="cu-tabletop">
              <label>
                <input
                  type="checkbox"
                  checked={full}
                  disabled={!pageFiles.length}
                  onChange={() =>
                    pick(
                      full
                        ? ids.filter((x) => !pageFiles.some((r) => r.id === x))
                        : Array.from(new Set([...ids, ...pageFiles.map((f) => f.id)]))
                    )
                  }
                />
                全选本页
              </label>
              <small>第 {page + 1} 页</small>
            </div>
          ) : (
            !cls && (
              <div className="cu-tabletop">
                <span>资料名称</span>
                <span>共享范围</span>
              </div>
            )
          )}
          <div className="cu-scroll" key={page}>
            {!items.length && (
              <Empty
                text={files.length ? '没有匹配的资料' : '暂无资料'}
                reset={
                  files.length
                    ? () => {
                        search('');
                        filter('全部资料');
                        reset();
                      }
                    : undefined
                }
              />
            )}
            {items.map((k) => {
              const parts = groups.get(k)!;
              return (
                <section className="cu-group" key={k}>
                  {cls && (
                    <button
                      className="cu-folder"
                      aria-expanded={!folded.includes(k)}
                      onClick={() => fold(toggle(folded, k))}
                    >
                      <FolderClosed />
                      <strong>{k}</strong>
                      <small>{parts.length} 份</small>
                      <ChevronDown />
                    </button>
                  )}
                  {(!cls || !folded.includes(k)) &&
                    parts.map((r) => {
                      const count = r.grants?.filter((g) => g.kind === 'class').length || 0;
                      return (
                        <div
                          className="cu-file"
                          key={r.id}
                          data-active={multi ? ids.includes(r.id) : file?.id === r.id}
                        >
                          <button
                            aria-pressed={multi ? ids.includes(r.id) : file?.id === r.id}
                            onClick={() =>
                              multi ? pick(toggle(ids, r.id)) : select(r.id === id && cls ? '' : r.id)
                            }
                          >
                            {multi && <i className="cu-tick">{ids.includes(r.id) && <Check />}</i>}
                            <Cover name={r.chapter} index={files.indexOf(r)} />
                            <span title={r.name}>
                              {r.name}
                              <small>
                                {r.materialGroup || '课堂课件'}　·　{materialFormat(r)}　·　{r.sizeLabel}
                              </small>
                            </span>
                            {!multi && !cls && (
                              <small>{count ? '已共享 ' + count + ' 班' : '仅自己可见'}</small>
                            )}
                          </button>
                          {!multi && cls && (
                            <button className="cu-btn" onClick={() => quiz([r])}>
                              出题
                            </button>
                          )}
                        </div>
                      );
                    })}
                </section>
              );
            })}
          </div>
          {controls}
        </div>
        {multi ? (
          <section className="cu-side">
            <div className="cu-section">
              <h2>已选 {selected.length} 份</h2>
              <button disabled={!selected.length} onClick={() => pick([])}>
                清空
              </button>
            </div>
            <div className="cu-scroll">
              {!selected.length && <Empty text="请选择出题资料" />}
              {selected.map((r) => (
                <div key={r.id} className="cu-file">
                  <Cover name={r.chapter} index={files.indexOf(r)} />
                  <span>
                    {r.name}
                    <small>
                      {materialFormat(r)}　·　{r.sizeLabel}
                    </small>
                  </span>
                  <button
                    className="cu-icon"
                    aria-label={'移除 ' + r.name}
                    onClick={() => pick(toggle(ids, r.id))}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
            <footer>
              <button
                className="cu-btn"
                disabled={!selected.length}
                onClick={() => ask('结合《' + selected.map((r) => r.name).join('、') + '》整理教学重点')}
              >
                <Rabbit />
                问小铃
              </button>
              <button className="cu-btn main" disabled={!selected.length} onClick={() => quiz(selected)}>
                合并出题
              </button>
            </footer>
          </section>
        ) : (
          file && (
            <section className="cu-side">
              <div className="cu-scroll" key={file.id}>
                <Cover name={file.name} sub={file.chapter} index={files.indexOf(file)} />
                <div className="cu-section">
                  <h3>{file.name}</h3>
                  {cls && (
                    <button className="cu-icon" aria-label="收起资料详情" onClick={() => select('')}>
                      <X />
                    </button>
                  )}
                </div>
                <small>
                  {file.lessonTitle || file.chapter}　·　{materialFormat(file)}　·　{file.sizeLabel}
                </small>
                {grant && (
                  <>
                    <h3 className="cu-divider">班级共享</h3>
                    <ClassList
                      classes={state.classes}
                      ids={shared}
                      change={(classId) => grant(file.id, classId, !shared.includes(classId))}
                    />
                  </>
                )}
                <Knowledge on={file.mountedToAI} change={() => mount(file.id, !file.mountedToAI)} />
              </div>
              <footer>
                <DownloadButton file={file} />
                <button className="cu-btn main" onClick={() => quiz([file])}>
                  用这份资料出题
                </button>
              </footer>
            </section>
          )
        )}
      </div>
      {showUpload && (
        <UploadForm
          state={state}
          cls={cls}
          group={category === '全部资料' ? '课堂课件' : category}
          close={() => show(false)}
          done={create}
        />
      )}
    </>
  );
}
