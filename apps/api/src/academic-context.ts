import { BadRequestException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { Role } from './auth-types';

export interface AcademicContext {
  db: PoolClient;
  userId: string;
  memberId: string;
  workspaceId: string;
  role: Role;
  personal: boolean;
  inviteCode: string;
}
export type Input = Record<string, unknown>;

export function identifier(value: unknown): string {
  if (typeof value !== 'string' ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) throw new BadRequestException();
  return value.toLowerCase();
}

export function numberIn(value: unknown, low: number, high: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < low || value > high)
    throw new BadRequestException();
  return value;
}

export function label(value: unknown, max = 80) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f]/.test(value))
    throw new BadRequestException();
  return value.trim();
}

export function page(body: Input) {
  const offset = numberIn(body.offset ?? 0, 0, 1_000_000);
  const limit = numberIn(body.limit ?? 20, 1, 100);
  const q = body.q === undefined || body.q === '' ? '' : label(body.q);
  return { offset, limit, q };
}
