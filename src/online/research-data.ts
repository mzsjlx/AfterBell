import type { components } from './generated/api';
import type { Controls } from './auth';
import type { Navigate, Route } from './study';

type Schemas = components['schemas'];
export type ResearchPage = Schemas['ResearchPageDto'];
export type Project = Schemas['ResearchProjectDto'];
export type Question = Schemas['ResearchQuestionDto'];
export type Resource = Schemas['ResearchResourceDto'];
export type Receipt = Schemas['ResearchReceiptDto'];
export type ResearchProps = {
  auth: Controls; route: Route; go: Navigate; teacher: boolean; data: ResearchPage;
  reload: () => void; group: ResearchPage['groups'][number];
};
export const projects = { preview: '项目预习', simulation: '仿真实验', case: '实践案例', video: '实验视频' };
export const questions = { concept: '概念理解', exercise: '习题思路', experiment: '实验操作', other: '其他问题' };
export const answers = { waiting: '待解答', answered: '已解答', confused: '仍有疑问', solved: '已解决' };
export const endpoint = (action: string) => '/community/research-' + action;
