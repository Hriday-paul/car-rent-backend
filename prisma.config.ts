import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema',
  migrations: {
    path: 'prisma/migrations',
  },
  engine: 'classic',
  datasource: {
    // not prisma's env(): that throws, and `npm install` runs `prisma generate` before .env exists
    url: process.env.DATABASE_URL ?? '',
  },
});
