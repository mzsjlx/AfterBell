import { argon2id, hash, verify } from 'argon2';
import { randomBytes } from 'node:crypto';

export const hashPassword = (value: string) => hash(value, {
  type: argon2id, memoryCost: 32768, timeCost: 3, parallelism: 1,
});

// Unknown accounts take the same verification path as registered accounts.
let dummy: Promise<string> | undefined;
export async function checkPassword(encoded: string | null, password: string) {
  dummy ??= hashPassword(randomBytes(32).toString('hex'));
  const comparison = await dummy;
  return await verify(encoded || comparison, password) && !!encoded;
}
