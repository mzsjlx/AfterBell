import { useEffect, useState } from 'react';
import { Check, ClipboardCheck, FileImage, FileSpreadsheet, FileText, Presentation } from 'lucide-react';
import { RequestFailure, type Controls, type User } from './auth';
import type { MaterialItem, MaterialList } from './material-api';
import { errorText, useAcademic, useMutation, type MaterialRef, type Navigate, type Route } from './study';

export type MaterialProps = { auth: Controls; user: User; go: Navigate; route: Route;
  desktop?: boolean; courseHeader?: HTMLDivElement | null; previousRoute?: Route; back: () => void; onAppearance: () => void };
export type MaterialGroup = MaterialList['groups'][number];
export const groupName = (g: MaterialGroup) => g.course + ' · ' + g.name;
export const libraries = { personal: '个人资料', course: '课程资料', school: '学校资料' };
export const refFor = ({ id, revision, groupId }: MaterialItem): MaterialRef => ({
  id, revision, groupId: groupId || undefined,
});
const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'short', day: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export const stamp = (value: string) => time.format(new Date(value));
export const fileSize = (n: number) => n < 1024 ? n + ' B' :
  n < 1048576 ? Math.ceil(n / 1024) + ' KiB' : (n / 1048576).toFixed(1) + ' MiB';
export const accessChanged = (e: unknown) =>
  e instanceof RequestFailure && [403, 404, 409, 410].includes(e.status || 0);

// A resumed tab must re-read both its scope and contents before showing them.
export function useLibraryRead<T>(auth: Controls, command: string, body: object) {
  const result = useAcademic<T>(auth, '/materials/' + command, body);
  const { reload } = result;
  useEffect(() => {
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [reload]);
  return result;
}

export function Format({ format }: { format: string }) {
  const ext = format.toLowerCase();
  const Icon = ext === 'pptx' ? Presentation : ext === 'xlsx' ? FileSpreadsheet :
    ['jpg', 'jpeg', 'png'].includes(ext) ? FileImage : FileText;
  return <span className="mat-format" data-ext={ext} aria-hidden="true"><Icon size={22} />{ext.toUpperCase()}</span>;
}

export function QuizCheck({ auth, items, invalidate, go }: {
  auth: Controls; items: MaterialRef[]; invalidate: () => void; go: Navigate;
}) {
  const { saving, write } = useMutation(auth);
  const [verified, show] = useState(false);
  return <>
    <button type="button" className="mat-action" disabled={saving || !items.length} onClick={() => {
      show(false);
      write<{ items: MaterialItem[] }>('/materials/quiz', { items }, result => {
        if (result.items.length === items.length) show(true);
        else invalidate();
      }, e => {
        auth.notify(errorText(e));
        if (accessChanged(e)) invalidate();
      });
    }}><ClipboardCheck size={17} />检查出题权限</button>
    <button type="button" className="mat-action mat-primary" disabled={saving || !items.length}
      onClick={() => go({ page: 'compose', selected: items, groupId: items[0].groupId })}>按资料出题</button>
    {verified && <p className="mat-verified" role="status"><Check size={17} />
      已核对 {items.length} 份资料的出题权限</p>}
  </>;
}
