import type { AppState, MaterialGrant, ResourceFile, TeacherMaterialGroup } from '../types';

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

const SEED_GROUP_MAP: Record<string, TeacherMaterialGroup> = {
  'res-thevenin-design': '实验指导',
  'res-1': '习题试卷',
  'res-2': '课堂课件',
  'res-3': '实验指导',
  'res-4': '课堂课件',
  'res-5': '平时补充',
  'res-9': '私人草稿',
  'res-extra-note': '平时补充',
  'res-extra-ans': '参考答案',
  'res-extra-read': '拓展阅读',
};

function inferMaterialGroup(r: ResourceFile): TeacherMaterialGroup {
  if (r.materialGroup) return r.materialGroup;
  if (SEED_GROUP_MAP[r.id]) return SEED_GROUP_MAP[r.id];
  const n = r.name || '';
  if (/草稿|命题|内部/.test(n)) return '私人草稿';
  if (/答案|解答|解析/.test(n)) return '参考答案';
  if (/实验|示波器|接线|操作/.test(n)) return '实验指导';
  if (/试卷|真题|习题|例题|测验/.test(n)) return '习题试卷';
  if (/拓展|前沿|论文|阅读|案例/.test(n)) return '拓展阅读';
  if (r.fileType === 'PPT' || /课件|讲义|演示/.test(n)) return '课堂课件';
  return '平时补充';
}

export function migrateMaterials(state: AppState): AppState {
  const existingIds = new Set(state.resources.map((r) => r.id));
  const extraSeeds: ResourceFile[] = [
    {
      id: 'res-extra-note',
      name: '戴维南与诺顿等效易错点速查卡',
      fileType: 'PDF',
      sizeLabel: '920 KB',
      sizeBytes: 942080,
      kpId: 'kp-thevenin',
      chapter: '第 4 章',
      lessonTitle: '平时补充 · 考前辨析',
      materialGroup: '平时补充',
      source: '本校',
      uploaderName: state.opsConfig.teacherName || '周明远',
      uploadedAt: '2026-12-20',
      summary: '汇总 6 类受控源置零误区与参考方向关联速查图示，适合课后复习。',
      publishedToPlaza: true,
      mountedToAI: true,
      likes: 14,
      ownerId: LOCAL_TEACHER,
      grants: state.classes.map((c) => ({ kind: 'class', target: c.id, issuer: LOCAL_TEACHER })),
    },
    {
      id: 'res-extra-ans',
      name: '第四章课后习题标准推导与参考答案',
      fileType: 'PDF',
      sizeLabel: '1.4 MB',
      sizeBytes: 1468006,
      kpId: 'kp-thevenin',
      chapter: '第 4 章',
      lessonTitle: '平时补充 · 习题参考',
      materialGroup: '参考答案',
      source: '本校',
      uploaderName: state.opsConfig.teacherName || '周明远',
      uploadedAt: '2026-12-19',
      summary: '包含外加电源法与开路短路法双解法完整步骤，标注得分采分点。',
      publishedToPlaza: true,
      mountedToAI: true,
      likes: 22,
      ownerId: LOCAL_TEACHER,
      grants: state.classes.map((c) => ({ kind: 'class', target: c.id, issuer: LOCAL_TEACHER })),
    },
    {
      id: 'res-extra-read',
      name: '宽禁带功率器件开关暂态工程拓展导读',
      fileType: 'PDF',
      sizeLabel: '2.1 MB',
      sizeBytes: 2202009,
      kpId: 'kp-transient',
      chapter: '第 5 章',
      lessonTitle: '课外拓展阅读',
      materialGroup: '拓展阅读',
      source: '本校',
      uploaderName: state.opsConfig.teacherName || '周明远',
      uploadedAt: '2026-12-17',
      summary: '结合 SiC MOSFET 实测波形展示一阶 RC 吸收电路如何抑制换路过电压。',
      publishedToPlaza: true,
      mountedToAI: false,
      likes: 9,
      ownerId: LOCAL_TEACHER,
      grants: [{ kind: 'class', target: state.classes[0]?.id || 'cls-ee2401', issuer: LOCAL_TEACHER }],
    },
  ];
  const extraDefaults = extraSeeds.filter((item) => !existingIds.has(item.id));

  const combined = [...state.resources, ...extraDefaults];

  return { ...state, resources: combined.map(r => {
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
    const materialGroup = inferMaterialGroup(r);
    return { ...rest, ownerId, grants, savedToLibrary, tags, lessonTitle, materialGroup, modifiedAt: r.modifiedAt ?? legacyTimestamp(r.uploadedAt), ...sample };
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
