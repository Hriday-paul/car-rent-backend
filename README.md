# Car Rental (Backend)

Express + TypeScript + Prisma + PostgreSQL boilerplate with authentication and three roles: `ADMIN`, `OWNER`, `CUSTOMER`.

## Getting started

```bash
npm install
cp .env.example .env      # then fill in DATABASE_URL, the secrets and ADMIN_*
npm run db:migrate        # creates the tables
npm run seed:admin        # creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev               # http://localhost:5000
```

With `NODE_ENV=development` and no SMTP credentials, OTPs are printed in the server console instead of emailed.

| Script | Does |
| --- | --- |
| `npm run dev` | Start with reload |
| `npm run build` / `npm start` | Compile to `dist` / run it |
| `npm run typecheck` | Type check only |
| `npm run db:migrate` / `npm run db:deploy` | Migrate in development / production |

## Email queue

Emails are sent in the background with BullMQ, so **Redis must be running**:

```bash
docker run -d --name redis-db -p 6379:6379 redis:7-alpine
```

`addEmailJob({ to, subject, html })` (`src/queues/email.queue.ts`) adds a job and `src/workers/email.worker.ts` sends it. A failed email is tried 3 times. The worker runs inside the API process.

To add another queue: add its name to `queues/jobs.name.ts`, create `queues/x.queue.ts` and `workers/x.worker.ts`, then import the worker in `workers/index.ts`.

## Endpoints

Base path: `/api/v1`. Responses use `{ success, message, data, meta? }`.

### Auth

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/auth/signup` (or `/auth/create`) | `name, email, password, phone?, role?` | `role`: `CUSTOMER` (default) or `OWNER`. Returns `otpToken` |
| POST | `/auth/verify-otp` | `otp` | Needs the OTP token |
| POST | `/auth/resend-otp` | `email` | Signup OTP only |
| POST | `/auth/login` | `email, password` | Returns `user, accessToken, refreshToken` |
| POST | `/auth/login/social` | `idToken, role?` | `idToken` is the Firebase ID token of a Google login. Logs in, connects the account with the same email, or creates one. Same response as login |
| POST | `/auth/refresh` | `refreshToken` | |
| POST | `/auth/forgot-password` | `email` | Returns an OTP `token` |
| PATCH | `/auth/reset-password` | `newPassword, confirmPassword` | Needs the same OTP token, after `verify-otp` |
| PATCH | `/auth/change-password` | `oldPassword, newPassword, confirmPassword` | Logged in |

Send the access token as `Authorization: Bearer <token>`. Send the OTP token in the `token` header (`Authorization` also works).

### Users

| Method | Path | Access |
| --- | --- | --- |
| GET | `/users/my-profile` | Any role |
| PATCH | `/users/update-my-profile` | Any role. JSON, or form-data with `data` (JSON string) and `picture` |
| DELETE | `/users/delete-account` | Customer, owner |
| GET | `/users?searchTerm&role&page&limit&sortBy&sortOrder` | Admin |
| POST | `/users` | Admin. Adds a verified user with any role |
| GET | `/users/:id` | Admin |
| PATCH | `/users/status/:id` | Admin. `{ "status": false }` blocks the user |
| DELETE | `/users/delete-account/:id` | Admin |

### Cars

| Method | Path | Access | Body |
| --- | --- | --- | --- |
| POST | `/cars` | Owner | `rate, brand, model` required. Optional: `car_type` (`BUS`, `TRUCK`, `HIACE`, `MINI_CAR`), `drive_type` (`LEFT_HAND`, `RIGHT_HAND`), `body_type, engine, color, fuel_type, transmission, gear_box` (text), `mileage, year, seat` (numbers), `air_condition` (boolean) |
| PATCH | `/cars/:id` | Owner of the car, admin | Any of the fields above, at least one. `null` clears an optional field |
| DELETE | `/cars/:id` | Owner of the car, admin | Refused with 409 while the car has a `PENDING` or `CONFIRMED` booking |

JSON only: car pictures cannot be uploaded yet. Fields not listed are ignored, so `ownerId` always comes from the access token.

## Structure

```
prisma/schema/        # database schema
src/
  config/             # environment variables (required ones are checked at startup)
  middleware/         # auth(roles), rate limiter, validation, error handler
  modules/
    auth/  otp/  user/   # rout -> validator -> controller -> service
  redis/              # Redis connection used by BullMQ
  queues/             # BullMQ queues + job names
  workers/            # BullMQ workers (index.ts imports the active ones)
  scripts/seedAdmin.ts
  utils/              # mail, S3, passwords, responses
  routs.ts            # register new modules here
```

Restrict a route to roles with `auth(Role.ADMIN, Role.OWNER)`; `auth()` allows any logged-in user.
