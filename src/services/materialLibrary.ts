import type { AppState, MaterialGrant, ResourceFile } from '../types';

// The existing demo has one signed-in teacher. Keep identity stable when the display name changes.
export const LOCAL_TEACHER = 'teacher-local';
export const teachingSample = 'res-thevenin-design';
export function materialFormat(r: ResourceFile) {
  const ext = r.attachmentName?.match(/\.([a-z\d]{1,12})$/i)?.[1];
  return ext?.toUpperCase() || (/^[A-Z0-9]+$/.test(r.fileType) ? r.fileType : '格式未记录');
}
export function materialBytes(r: ResourceFile) {
  if (r.sizeBytes !== undefined) return r.sizeBytes;
  const match = r.sizeLabel.match(/^([\d.]+)\s*(GB|MB|KB|B)$/i);
  return match ? Number(match[1]) * 1024 ** ['B','KB','MB','GB'].indexOf(match[2].toUpperCase()) : 0;
}
function legacyTimestamp(label: string) {
  // Historical demo seed used MM-DD for the 2026 course.
  const date = /^\d{2}-\d{2}$/.test(label) ? '2026-' + label : label;
  return Date.parse(date) || 0;
}

const SEED_LESSON_MAP: Record<string, string> = {
  'res-1': '第 4 讲 · 含受控源线性单口网络等效',
  'res-2': '第 5 讲 · 一阶暂态换路定则与三要素推导',
  'res-3': '第 5 讲 · 一阶暂态换路定则与三要素推导',
  'res-4': '第 6 章 正弦稳态',
  'res-5': '第 3 讲 · 节点电压与超节点消元',
  'res-9': '内部命题草稿',
};

export function migrateMaterials(state: AppState): AppState {
  return { ...state, resources: state.resources.map(r => {
    const owned = r.uploaderName === state.opsConfig.teacherName || r.uploaderName === '周明远';
    const ownerId = r.ownerId ?? (owned ? LOCAL_TEACHER : 'peer-' + r.uploaderName);
    // Legacy "学生可见" meant access for every then-existing class. Snapshot that entitlement once.
    const grants = r.grants ?? (r.publishedToPlaza ? state.classes.map(c => ({
      kind: 'class' as const, target: c.id, issuer: ownerId,
    })) : []);
    const savedToLibrary = r.savedToLibrary ?? (!r.ownerId && r.mountedToAI && !r.bookmarked);
    const { category, ...rest } = r;
    const tags = [...new Set([...(r.tags ?? []), ...(category ? [category] : [])])];
    const sample = r.id === teachingSample ? { sizeBytes: 187462, sizeLabel: '183 KB', attachmentName: '戴维南定理实验教学设计.pdf' } : {};
    const lessonTitle = r.lessonTitle ?? SEED_LESSON_MAP[r.id];
    return { ...rest, ownerId, grants, savedToLibrary, tags, lessonTitle, modifiedAt: r.modifiedAt ?? legacyTimestamp(r.uploadedAt), ...sample };
  }) };
}

export function sharedWith(r: ResourceFile, kind: MaterialGrant['kind'], target: string) {
  return !!r.grants?.some(g => g.kind === kind && g.target === target);
}

export function inMyLibrary(r: ResourceFile) {
  if (r.removedFromLibrary) return false;
  return r.ownerId === LOCAL_TEACHER || sharedWith(r, 'teacher', LOCAL_TEACHER)
    || (r.publishedToPlaza && (!!r.bookmarked || !!r.savedToLibrary || r.mountedToAI
      || r.grants?.some(g => g.issuer === LOCAL_TEACHER) === true));
}

export function changeGrant(r: ResourceFile, kind: MaterialGrant['kind'], target: string, enabled: boolean): ResourceFile {
  if (!target || (kind === 'teacher' && (target === r.ownerId || target === LOCAL_TEACHER))) return r;
  const grants = r.grants ?? [];
  if (enabled) {
    if (!inMyLibrary(r) || sharedWith(r, kind, target)) return r;
    return { ...r, grants: [...grants, { kind, target, issuer: LOCAL_TEACHER }] };
  }
  return { ...r, grants: grants.filter(g => !(g.kind === kind && g.target === target &&
    (g.issuer === LOCAL_TEACHER || r.ownerId === LOCAL_TEACHER))) };
}

// Store binary data once under the same resource ID as its metadata and grants.
async function attachments() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('afterbell-materials', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function storeAttachment(id: string, file: File) {
  const db = await attachments();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(file, id);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function readMaterial(r: ResourceFile): Promise<Blob> {
  if (r.id === teachingSample) {
    const response = await fetch(import.meta.env.BASE_URL + 'materials/thevenin.pdf');
    if (!response.ok) throw new Error('示例原件读取失败');
    return response.blob();
  }
  if (r.attachmentName) {
    const db = await attachments();
    try {
      return await new Promise<Blob>((resolve, reject) => {
        const req = db.transaction('files').objectStore('files').get(r.id);
        req.onsuccess = () => req.result ? resolve(req.result) : reject(new Error('当前浏览器未找到原件'));
        req.onerror = () => reject(req.error);
      });
    } finally { db.close(); }
  }
  return new Blob([r.textContent ?? r.summary], { type: 'text/plain;charset=utf-8' });
}

export async function downloadMaterial(r: ResourceFile) {
  const blob = await readMaterial(r);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = r.attachmentName ?? r.name + (r.textContent ? '.md' : '-摘要.txt');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
