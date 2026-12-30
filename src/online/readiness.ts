import type { paths } from './generated/api';

type Ready = paths['/health/ready']['get']['responses'][200]['content']['application/json'];

function isReady(value: unknown): value is Ready {
  return typeof value === 'object' && value !== null
    && 'status' in value && value.status === 'ok'
    && 'requestId' in value && typeof value.requestId === 'string' && !!value.requestId;
}

export async function checkReadiness(signal: AbortSignal): Promise<Ready> {
  const response = await fetch('/health/ready', {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (response.status !== 200) throw new Error('Service unavailable');
  const result: unknown = await response.json();
  if (!isReady(result)) throw new Error('Invalid service response');
  return result;
}
