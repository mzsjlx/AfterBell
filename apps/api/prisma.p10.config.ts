// Only used on a new local container database by the previous-release drill.
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: '../../output/verification/p11-baseline/migrations' },
  datasource: { url: env('MIGRATION_DATABASE_URL') },
});
