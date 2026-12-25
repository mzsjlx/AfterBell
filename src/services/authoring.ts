import type {
  AppState,
  ClassGroup,
  ResourceFile,
  TaskCategory,
  TaskOrigin,
  TaskPackage,
  TaskQuestion,
} from '../types';

export const kinds = ['choice', 'blank', 'short'] as const;
export const kindNames = { choice: '选择题', blank: '填空题', short: '简答题' };
export const durationFor = (category: TaskCategory) =>
  ({ 作业: '不限时', 测试: '25 分钟', 考试: '90 分钟' })[category];
export function taskTitleFor(
  state: AppState,
  files: ResourceFile[],
  category: TaskCategory,
  origin: TaskOrigin,
) {
  const primary = files[0];
  const kp = state.knowledgePoints.find((k) => k.id === primary?.kpId);
  const base =
    files.length > 1
      ? files.length + '份资料综合'
      : primary
        ? primary.attachmentName
          ? primary.name.slice(0, 16)
          : kp?.shortLabel.replace(/·/g, '与') || primary.name.slice(0, 16)
        : state.opsConfig.courseTitle;
  return (origin === 'lesson_post' ? '课后巩固 · ' : '') + base + category;
}

export function circuitExamples(course: string, files: ResourceFile[]) {
  return (
    /电路/.test(course) &&
    files.length > 0 &&
    files.every((f) =>
      /电路|电压|电流|电感|电容|电阻|阻抗|正弦稳态|相量|暂态|示波器|谐振|换路|戴维[南宁]|基尔霍夫|三相|功率|受控源|叠加定理|节点电|网孔|诺顿|阻容|阻感|运放|电源/.test(
        f.name,
      ),
    )
  );
}

export function problem(q: TaskQuestion, extended: boolean) {
  if (!q.prompt.trim()) return '请填写题干';
  if (q.kind === 'choice') {
    if (q.options?.length !== 4 || q.options.some((o) => !o.trim())) return '请填完四个选项';
    if (new Set(q.options.map((o) => o.trim())).size !== 4) return '选项不能重复';
    if (!Number.isInteger(q.correctIndex) || !q.options[q.correctIndex!]) return '请选择正确选项';
  } else if (!q.referenceAnswer?.trim()) return '请填写标准答案';
  if (extended && (q.extensions?.length !== 3 || q.extensions.some((t) => !t.trim())))
    return '请补全三道拓展问题';
  return '';
}

// Never coerce a missing answer to A or insert unrelated extension questions.
export function checkModelPaper(
  items: unknown,
  counts: number[],
  extended: boolean,
): asserts items is TaskQuestion[] {
  if (
    !Array.isArray(items) ||
    items.length !== counts.reduce((a, b) => a + b, 0) ||
    kinds.some((k, i) => items.filter((x) => x?.kind === k).length !== counts[i])
  )
    throw Error('返回的题型或数量与设置不符，请重新生成。');
  const strings = (a: unknown) => Array.isArray(a) && a.every((s) => typeof s === 'string');
  items.forEach((q, i) => {
    if (
      typeof q.prompt !== 'string' ||
      (q.kind === 'choice' ? !strings(q.options) : typeof q.referenceAnswer !== 'string') ||
      (extended && !strings(q.extensions)) ||
      problem(q, extended)
    )
      throw Error('第 ' + (i + 1) + ' 题的内容、答案或拓展不完整，请重新生成。');
  });
}

export function forClasses(draft: TaskPackage, classes: ClassGroup[]) {
  const stamp = Date.now();
  return classes.map((cls, idx): TaskPackage => ({
    ...draft,
    id: 'pkg-' + stamp + '-' + idx + '-' + cls.id,
    classId: cls.id,
    className: cls.name,
    publishedAt: '刚刚',
    submitted: false,
    classSubmissions: [],
    questions: draft.questions.map((q, j) => ({ ...q, id: 'tq-' + stamp + '-' + idx + '-' + j })),
  }));
}
