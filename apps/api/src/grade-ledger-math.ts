import { BadRequestException } from '@nestjs/common';
import { identifier, numberIn } from './academic-context';
import { AuthError } from './auth-store';
import { object } from './paper-bank';
import type { LedgerRuleDto, LedgerScoresDto, LedgerSourceDto, LedgerTaskDto,
  LedgerTopicDto, LedgerValuesDto, LedgerWeightsDto } from './grade-ledger-types';

export const sample: LedgerRuleDto = {
  revision: 0, createdAt: null, weights: { classroom: 20, homework: 35, test: 20, exam: 25 },
};

export function invalid(message: string): never {
  throw new AuthError('GRADE_CONFLICT', message, 409);
}

const parts = ['classroom','homework','test','exam'] as const;
export function weightsOf(value: unknown): LedgerWeightsDto {
  const input = object(value);
  const weights = { ...sample.weights };
  for (const part of parts) weights[part] = numberIn(input[part], 0, 100);
  if (Object.values(weights).reduce((sum, n) => sum+n) !== 100)
    throw new AuthError('GRADE_WEIGHTS','四项权重相加必须为 100%。');
  return weights;
}

const cents = (value: number) => Math.round(value * 100);
function score(value: unknown) {
  if (value === null) return null;
  if (typeof value !== 'number' || value < 0 || value > 100 || cents(value)/100 !== value)
    throw new AuthError('GRADE_SCORE','分数须在 0 至 100 之间，最多保留两位小数。');
  return value;
}

export function valuesOf(value: unknown, tasks: LedgerTaskDto[]): LedgerValuesDto {
  const input = object(value);
  if (!Array.isArray(input.missingIds)) throw new BadRequestException();
  const missingIds = input.missingIds.map(identifier);
  if (new Set(missingIds).size !== missingIds.length) throw new BadRequestException();
  const allowed = new Set(tasks.filter(task => task.canMarkMissing).map(task => task.recipientId));
  if (missingIds.some(id => !allowed.has(id))) invalid('缺交范围已变化，请核对当前提交情况。');
  return {
    classroom: score(input.classroom), test: score(input.test), exam: score(input.exam), missingIds,
  };
}

// All rounding uses nonnegative integer hundredths. Normalize each paper first,
// average the papers, then round the weighted sum once at the end.
export function calculate(rule: LedgerRuleDto, source: LedgerSourceDto): LedgerScoresDto {
  const { weights } = rule;
  const { classroom, test, exam, missingIds } = source.values;
  const missing = new Set(missingIds);
  const scores = source.tasks.flatMap(t => missing.has(t.recipientId) ? [0] :
    t.score === null ? [] : [cents(t.score)]);
  const components = {
    classroom: classroom === null ? null : Math.min(10000, Math.max(0,cents(classroom)+cents(source.bonus)))/100,
    homework: scores.length ? Math.round(scores.reduce((sum,n) => sum+n, 0)/scores.length)/100 : null,
    test, exam,
  };
  const weighted = parts.reduce((sum,k) => sum+cents(components[k] ?? 0)*weights[k],0);
  const absent = parts.some(k => weights[k] > 0 && components[k] === null);
  return { ...components, total: absent ? null : Math.round(weighted/100)/100 };
}

export function canConfirm(rule: LedgerRuleDto, source: LedgerSourceDto) {
  if (!rule.revision || calculate(rule,source).total === null) return false;
  const missing = new Set(source.values.missingIds);
  return !rule.weights.homework || source.tasks.every(task => task.score !== null || missing.has(task.recipientId));
}

export function percent(points: number, max: number) {
  return Math.round(cents(points)*100/max)/100;
}

// Equal weight for each question with an explicit knowledge label. Keep raw
// counts until after filtering to avoid averaging student averages.
export type TopicFact = {
  name: string; percent: number; error: boolean;
  recipientId?: string; lessonId?: string|null;
  chapter?: string; questionKey?: string; title?: string; prompt?: string;
};
export function summarize(facts: TopicFact[], dimension: 'name'|'chapter' = 'name'): LedgerTopicDto[] {
  const groups = new Map<string, LedgerTopicDto>();
  for (const item of facts) {
    const name = item[dimension];
    if (!name) continue;
    const row = groups.get(name) ?? { name, count:0, errors:0, percent:0 };
    row.count++;
    row.errors += Number(item.error);
    row.percent += cents(item.percent);
    groups.set(name,row);
  }
  return [...groups.values()].map(row => ({ ...row, percent: Math.round(row.percent/row.count)/100 }))
    .sort((a,b) => b.errors-a.errors || b.count-a.count || a.name.localeCompare(b.name,'zh-CN'));
}
