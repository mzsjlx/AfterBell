import type { Controls } from './auth';
import type { MaterialList } from './material-api';
import type { PaperCatalog, StudentTasks } from './paper-api';
import type { Catalog, Route } from './study';

export type SearchHit = { kind: string; label: string; route: Route };

// The paper endpoints return the member's catalog. Do not open a paper,
// retrieve its questions, or fetch individual student responses to search it.
async function papers(read: Controls['academic'], teacher: boolean, q: string, signal: AbortSignal) {
  const hits: SearchHit[] = [];
  const term = q.toLowerCase();
  const matches = (s: string) => s.toLowerCase().includes(term);
  if (teacher) {
    const data = await read<PaperCatalog>('/papers/catalog', {}, signal);
    for (const { assignmentId, title, targets } of data.assignments) {
      const label = [title, ...targets.map(t => t.course+' · '+t.name)].join(' · ');
      if (matches(label)) hits.push({ kind:'作业', label, route:{page:'issued',assignmentId} });
    }
    for (const { paperId, title, revision } of data.papers) {
      if (matches(title)) hits.push({ kind:'试卷', label:title+' · 第 '+revision+' 版', route:{page:'compose',paperId} });
    }
  } else {
    const data = await read<StudentTasks>('/papers/tasks', {}, signal);
    for (const { recipientId, title, course, name } of data.items) {
      const label = [title, course, name].join(' · ');
      if (matches(label)) hits.push({ kind:'作业', label, route:{page:'answer',recipientId} });
    }
  }
  return hits;
}

// Each term and each library is authorized separately. Discover them from
// this session, keep the exact grant on the link and bound requests per batch.
export async function* desktopSearch(read: Controls['academic'], teacher: boolean, q: string, signal: AbortSignal) {
  const queue: (() => Promise<SearchHit[]>)[] = [];
  function courses(termId?: string, offset = 0) {
    queue.push(async () => {
      const data = await read<Catalog>('catalog', { termId, q, offset, limit: 12 }, signal);
      if (!termId) for (const term of data.terms) {
        if (term.id !== data.termId) courses(term.id);
      }
      if (data.termId && data.items.length && offset + data.items.length < data.total)
        courses(data.termId, offset + data.items.length);
      return data.items.map(g => ({
        kind:'课程', label:[g.name,g.groupName,g.termName].join(' · '),
        route:{page:'detail' as const, groupId:g.id},
      }));
    });
  }
  function library(scope: 'personal' | 'school' | 'course', group?: MaterialList['groups'][number], offset = 0) {
    queue.push(async () => {
      const data = await read<MaterialList>('/materials/list', {
        library:scope, groupId:group?.id, q, offset, limit:12,
      }, signal);
      if (scope === 'school' && !offset) for (const g of data.groups) library('course', g);
      if (data.items.length && offset + data.items.length < data.total)
        library(scope, group, offset + data.items.length);
      const name = group ? group.course+' · '+group.name : scope === 'personal' ? '个人' : '校内';
      return data.items.map(m => ({
        kind:'资料', label:m.title+' · '+name,
        route:{page:'material' as const, materialId:m.id, groupId:m.groupId || undefined},
      }));
    });
  }
  courses();
  queue.push(() => papers(read, teacher, q, signal));
  library('school');
  if (teacher) library('personal');
  // Query the first scopes up front. Large schools can continue on demand
  // without starting an unbounded fan-out on each keystroke.
  while (queue.length) {
    signal.throwIfAborted();
    const batch = queue.splice(0, 4);
    const hits = (await Promise.all(batch.map(fetchPage => fetchPage()))).flat();
    yield { hits, more:queue.length > 0 };
  }
}
