import { defineConfig } from 'drizzle-kit';
import { getDatabaseConfig } from './config.ts';

const dbConfig = getDatabaseConfig({ preferAdmin: true });

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: dbConfig.host,
    ...(dbConfig.port ? { port: dbConfig.port } : {}),
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    ssl: dbConfig.ssl,
  },
  verbose: true,
});
