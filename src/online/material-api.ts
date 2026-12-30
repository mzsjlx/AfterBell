import type { components } from './generated/api';

type Schemas = components['schemas'];
export type MaterialItem = Schemas['MaterialItemDto'];
export type MaterialDetail = Schemas['MaterialDetailDto'];
export type MaterialList = Schemas['MaterialListDto'];
export type MaterialHit = Schemas['MaterialHitDto'];
