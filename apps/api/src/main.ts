import { createApp } from './app';
import { AppConfig, ConfigurationError, readConfig } from './config';

export async function bootstrap(config: AppConfig) {
  const app = await createApp(config);
  app.enableShutdownHooks();
  await app.listen(config.port, '127.0.0.1');
  console.log(JSON.stringify({ event: 'api.started', port: config.port }));
}

if (require.main === module) Promise.resolve().then(() => bootstrap(readConfig())).catch((error: unknown) => {
  const message = error instanceof ConfigurationError ? error.message : 'API 启动失败，请检查配置与端口占用。';
  console.error(JSON.stringify({ event: 'api.start_failed', message }));
  process.exitCode = 1;
});
