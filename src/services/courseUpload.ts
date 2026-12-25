import { LOCAL_TEACHER, storeAttachment } from './materialLibrary';
import { formatYMD } from '../utils/dateFormat';
import type { AppState, ResourceFile, ResourceFileType, TeacherMaterialGroup } from '../types';

type MaterialInput = {
  name: string;
  file: File | null;
  format: ResourceFileType;
  group: TeacherMaterialGroup;
  chapter: string;
  lesson: string;
  classIds: string[];
  mounted: boolean;
};

// The metadata and its audience must only be published after the local attachment transaction commits.
export async function createCourseFile(state: AppState, input: MaterialInput): Promise<ResourceFile> {
  const { file, group, format, lesson, classIds } = input;
  const chapter = input.chapter.trim() || '第 6 章';
  const id = 'res-mobile-' + Date.now();
  const kp =
    state.knowledgePoints.find((k) => chapter.replace(/\s+/g, '') === k.chapter.replace(/\s+/g, '')) ||
    state.knowledgePoints[3] ||
    state.knowledgePoints[0];
  if (file) await storeAttachment(id, file);
  return {
    id,
    ownerId: LOCAL_TEACHER,
    grants: state.classes
      .filter((c) => classIds.includes(c.id))
      .map((c) => ({ kind: 'class', target: c.id, issuer: LOCAL_TEACHER })),
    attachmentName: file?.name,
    sizeBytes: file?.size,
    modifiedAt: Date.now(),
    name: input.name.trim(),
    fileType: format,
    sizeLabel: file ? formatBytesLabel(file.size) : '无原件',
    kpId: kp?.id || '',
    chapter,
    lessonTitle: group === '课堂课件' ? lesson.trim() || chapter : group,
    materialGroup: group,
    source: '本校',
    uploaderName: state.opsConfig.teacherName,
    uploadedAt: formatYMD(),
    summary:
      (group === '课堂课件' ? lesson || chapter : group) +
      '配套课程资料（由 ' +
      state.opsConfig.teacherName +
      ' 老师上传）。',
    publishedToPlaza: false,
    mountedToAI: input.mounted,
    likes: 0,
  };
}

export const PRESET_LESSONS: { lessonTitle: string; chapter: string }[] = [
  { lessonTitle: '第 6 讲 · 一阶暂态与正弦稳态', chapter: '第 6 章' },
  { lessonTitle: '第 5 讲 · 一阶暂态换路定则与三要素推导', chapter: '第 6 章' },
  { lessonTitle: '第 4 讲 · 含受控源线性单口网络等效', chapter: '第 4 章' },
  { lessonTitle: '第 3 讲 · 节点电压与超节点消元', chapter: '第 3 章' },
];

export function detectFileTypeFromName(fileName: string): ResourceFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'PPT';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'DOC';
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) return '实践案例';
  if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm')) return '演示视频';
  if (lower.endsWith('.md')) return 'MD';
  return 'PDF';
}

export function formatBytesLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}
