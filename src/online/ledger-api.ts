import type { components } from './generated/api';
type Schemas = components['schemas'];

export const recordStates = ['estimated', 'provisional', 'confirmed', 'published', 'corrected'] as const;
export type RecordState = Schemas['LedgerRowDto']['status'];
export type LedgerGroupDto = Schemas['LedgerGroupDto'];
export type LedgerWeightsDto = Schemas['LedgerWeightsDto'];
export type LedgerRuleDto = Schemas['LedgerRuleDto'];
export type LedgerScoresDto = Schemas['LedgerScoresDto'];
export type LedgerValuesDto = Schemas['LedgerValuesDto'];
export type LedgerBonusDto = Schemas['LedgerBonusDto'];
export type LedgerTaskDto = Schemas['LedgerTaskDto'];
export type LedgerHistoryDto = Schemas['LedgerHistoryDto'];
export type LedgerTopicDto = Schemas['LedgerTopicDto'];
export type LedgerSourceDto = Schemas['LedgerSourceDto'];
export type LedgerRowDto = Schemas['LedgerRowDto'];
export type LedgerDto = Schemas['LedgerDto'];
