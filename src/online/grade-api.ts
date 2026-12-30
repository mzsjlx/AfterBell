import type { components } from './generated/api';

type Schemas = components['schemas'];
export type ReviewMark = Schemas['ReviewMarkDto'];
export type ReviewQuestion = Schemas['ReviewQuestionDto'];
export type ReviewRow = Schemas['ReviewRowDto'];
export type ReviewRecord = Schemas['ReviewRecordDto'];
export type ReviewAttempt = Schemas['ReviewAttemptDto'];
export type ReviewDetail = Schemas['ReviewDetailDto'];
export type ReviewRoster = Schemas['ReviewRosterDto'];
export type ReviewSkip = Schemas['ReviewSkipDto'];
export type ReviewBatch = Schemas['ReviewBatchDto'];
export type GradePreference = Schemas['GradePreferenceDto'];
