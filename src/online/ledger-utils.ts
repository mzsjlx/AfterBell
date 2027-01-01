import type { LedgerDto, LedgerRowDto, LedgerScoresDto, LedgerWeightsDto, RecordState } from './ledger-api';

export const parts = ['classroom', 'homework', 'test', 'exam'] as const;
export const names = { classroom: '课堂', homework: '作业', test: '测试', exam: '考试' };
export const states: Record<RecordState, string> = {
  estimated: '预估', provisional: '暂记', confirmed: '已确认', published: '已发布', corrected: '已更正',
};
export const visibleToStudent = (row: LedgerRowDto) => row.status === 'published' || row.status === 'corrected';
export const ruleName = (revision: number) => revision ? '规则第 ' + revision + ' 版' : '试算规则';
export const displayScore = (value: number | null) => value === null ? '—' : value.toFixed(2);
export const deltaText = (value: number) => (value > 0 ? '+' : '') + value;
export const groupOf = (book: LedgerDto) => book.groups.find(group => group.id === book.groupId);
export const weightLine = (weights: LedgerWeightsDto) => parts.map(part => names[part] + ' ' + weights[part] + '%').join(' · ');

// All arithmetic here is a local preview. The server re-computes from its own source data.
const cents = (n: number) => Math.round(n * 100);
// Round only the displayed component. Overall totals use the unrounded weights.
export const weightedPart=(n:number,weight:number)=>Math.round(cents(n)*weight/100)/100;
export function project(scores: Omit<LedgerScoresDto,'total'>, weights: LedgerWeightsDto): LedgerScoresDto {
  if (parts.some(k => weights[k] > 0 && scores[k] === null)) return { ...scores, total: null };
  const weighted = parts.reduce((sum, k) => sum + cents(scores[k] ?? 0) * weights[k], 0);
  return { ...scores, total: Math.round(weighted / 100) / 100 };
}

export function gradeInput(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return n >= 0 && n <= 100 && n === cents(n) / 100 ? n : null;
}

export function estimate(row: LedgerRowDto, marks: { classroom: string; test: string; exam: string }, missing: Set<string>) {
  const classroom = gradeInput(marks.classroom);
  const counted = row.tasks.flatMap(task => {
    if (missing.has(task.recipientId)) return [0];
    if (task.canMarkMissing || task.score === null) return [];
    return [cents(task.score)];
  });
  return project({
    classroom: classroom === null ? null : Math.min(100, Math.max(0, cents(classroom) + cents(row.bonus)) / 100),
    homework: counted.length ? Math.round(counted.reduce((sum, score) => sum + score, 0) / counted.length) / 100 : null,
    test: gradeInput(marks.test),
    exam: gradeInput(marks.exam),
  }, row.rule.weights);
}

// Preserve commas, line endings and quotes, while preventing spreadsheet formulas
// in user-provided text. Numeric grades stay machine-readable, even when negative.
function csvCell(value: string | number) {
  const cell = typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(value) ? "'" + value : String(value);
  return '"' + cell.replaceAll('"', '""') + '"';
}

export function ledgerCsv(book: LedgerDto) {
  const group = groupOf(book);
  if (!group) throw Error('当前班级不可用，请刷新。');
  const header = ['学期','课程','教学班','学号','姓名','状态','规则版本', ...(book.bands?['出勤','课堂加分']:[]), ...parts.map(k => names[k] + '权重'),
    ...parts.map(k => names[k] + '分'), '总评', '来源提示'];
  const rows = book.rows.map(row => [
    group.term, group.course, group.name, row.number, row.name, states[row.status], ruleName(row.rule.revision),
    ...(book.bands?[row.meetings ? row.attended+'/'+row.meetings : '—',row.bonus]:[]),
    ...parts.map(k => row.rule.weights[k] + '%'), ...parts.map(k => displayScore(row.scores[k])),
    displayScore(row.scores.total), row.stale ? '来源已更新' : '',
  ]);
  return '\ufeff' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function downloadLedger(book: LedgerDto) {
  const url = URL.createObjectURL(new Blob([ledgerCsv(book)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = ('成绩台账-' + groupOf(book)?.name).replace(/[\\/:*?"<>|]/g, '_') + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
