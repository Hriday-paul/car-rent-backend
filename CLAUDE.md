# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Express 4 + TypeScript backend for a Car Rental website (Prisma/PostgreSQL, Redis, BullMQ).

- Architecture (process model, request lifecycle, jobs, flows): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- File/module layout and conventions: [docs/STRUCTURE.md](docs/STRUCTURE.md)

## Commands

- `npm run dev` — `tsx watch src/server.ts`
- `npm run build` → `dist/`; `npm start` runs `dist/src/server.js`
- `npm run db:migrate` (development) / `npm run db:deploy` (production) — migrations; `db:migrate` also regenerates the client
- `npx prisma generate` — after schema edits without a migration (client lives in `generated/prisma`, not `@prisma/client`)
- `npm run seed:admin` — creates the first admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`

PostgreSQL and Redis must be running; there is no Docker setup. No tests or linter are configured; verify changes with `npm run typecheck`.