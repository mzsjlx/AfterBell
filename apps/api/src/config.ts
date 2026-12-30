import type { Purpose } from './auth-types';
import { AuthError } from './auth-store';

export interface AuthConfig {
  origin: string;
  sendSms?: (phone: string, code: string, purpose: Purpose) => Promise<void>;
  smsDelivery?: 'local' | 'gateway';
  smsCooldownSeconds?: number;
}

export interface AppConfig {
  databaseUrl: string;
  port: number;
  auth?: AuthConfig;
}

export class ConfigurationError extends Error {}

// This server-side relay accepts a template purpose, never a caller-supplied
// message or callback URL. No automatic retry after an ambiguous delivery.
function smsGateway(env: NodeJS.ProcessEnv, origin: string): Partial<AuthConfig> {
  const mode = env.AFTERBELL_SMS_MODE ?? 'off';
  if (mode === 'off') return {};
  const url = URL.parse(env.AFTERBELL_SMS_URL ?? '');
  const key = env.AFTERBELL_SMS_KEY;
  if (mode !== 'gateway' || !origin.startsWith('https://') ||
    !url || url.protocol !== 'https:' || url.search || url.hash || url.username || url.password ||
    !key || /[^\x21-\x7e]/.test(key)) {
    throw new ConfigurationError('请核对短信通道、HTTPS 服务地址和服务端凭据。');
  }
  return { smsDelivery: 'gateway', async sendSms(phone, code, purpose) {
    try {
      const response = await fetch(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ phone, code, purpose, validSeconds: 300 }),
      });
      // Require an explicit empty success response from the school relay.
      if (response.status === 204) return;
      await response.body?.cancel();
    } catch {
      // Never return provider diagnostics or include the request in logs.
    }
    throw new AuthError('SMS_UNAVAILABLE', '短信通道暂不可用，请稍后再试。', 503);
  }};
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = env.PORT ?? '3100';
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new ConfigurationError('PORT 须为 1 到 65535 之间的整数。');
  }

  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ConfigurationError('缺少 DATABASE_URL。');
  // Accept only the application identity. Query parameters could override parsed connection settings.
  const url = URL.parse(databaseUrl);
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)
    || url.username !== 'afterbell_app' || !url.password || !url.hostname
    || !/^\/[a-zA-Z0-9_-]+$/.test(url.pathname) || url.search || url.hash) {
    throw new ConfigurationError('DATABASE_URL 须使用 afterbell_app 的 PostgreSQL 连接地址。');
  }
  const production = env.NODE_ENV === 'production';
  const origin = env.AFTERBELL_ORIGIN ?? (production ? '' : 'http://127.0.0.1:5174');
  const parsed = URL.parse(origin);
  if (!parsed || parsed.origin !== origin || (parsed.protocol !== 'https:' &&
      (production || parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1'))) {
    throw new ConfigurationError('AFTERBELL_ORIGIN 应为完整 HTTPS 来源，开发环境可使用回环 HTTP 地址。');
  }
  return { databaseUrl, port: Number(port), auth: { origin, ...smsGateway(env,origin) } };
}
