import type { Controls, User } from './auth';
import type { Navigate, Route } from './study';
import type { PaperSource, TeacherQuestion } from './paper-api';

export type LibraryReceipt = {assignmentId:string; title:string; groups:string; total:number};
export type TeacherProps = { user:User; auth: Controls; route: Route; go: Navigate; back: () => void;
  previousRoute?: Route; onLibraryReturn?: (receipt:LibraryReceipt)=>void; onAppearance?: () => void };
export const sourceNames: Record<PaperSource, string> = {
  manual: '手动命题', materials: '资料专题', lesson: '课后巩固',
};
export const kinds = { choice: '单选题', blank: '填空题', text: '简答题' };
export const points = (items: TeacherQuestion[]) => items.reduce((sum, q) => sum + q.points, 0);
export const duration = (minutes: number) => minutes ? minutes + ' 分钟' : '不限时';

// datetime-local omits an offset. Keep the input and the read-only summary
// in the same school timezone, even when the device is set to a different one.
export const tomorrow = (serverTime: string) =>
  new Date(Date.parse(serverTime) + (24 + 8) * 3600000).toISOString().slice(0, 16);
export function toISO(value: string) {
  const time = Date.parse(value + '+08:00');
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

export const paperTypes = { homework:'作业', quiz:'测试', exam:'考试' };
export type PaperType = keyof typeof paperTypes;
export const typeSuffix = (type?:PaperType) => type && type!=='homework' ? ' · '+paperTypes[type] : '';
export const localDeadline = (time: string) =>
  new Date(Date.parse(time) + 8 * 3600000).toISOString().slice(0,16);
