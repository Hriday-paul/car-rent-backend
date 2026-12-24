# Architecture

Car rental backend: Express 4 + TypeScript (CommonJS) on PostgreSQL via Prisma, with BullMQ on Redis for background email. See [STRUCTURE.md](STRUCTURE.md) for the file layout.

**Status:** auth, user, car and booking APIs are built. Payments exist only as a database model; they have no routes yet.

## Process model

One Node process runs everything (`src/server.ts`):
- HTTP API on `PORT` (Express app from `src/index.ts`, mounted at `/api/v1`).
- BullMQ workers, started as a side effect of `import './workers'` in `src/index.ts`.

On `SIGINT`/`SIGTERM` it stops accepting requests, closes the worker, queue and Prisma, then exits (forced after 10 seconds). Queued emails stay in Redis for the next start.

## Request lifecycle

```
routs.ts → module router → middleware chain → controller → service → Prisma
                                                              └──→ queue → worker
```

Typical chain: `rateLimiter(n)` → `auth(...roles)` → multer (`localImageUpload()` in `utils/localUpload`) → `parseData()` (parses the JSON `data` field of multipart bodies) → validator → `req_validator()` → controller. Each route uses only the steps it needs.

- Controllers are wrapped in `catchAsync` and reply through `sendResponse`: `{ success, message, data, meta? }`.
- Services hold the business logic and throw `AppError(status, message)`.
- `middleware/globalErrorhandler` turns `AppError`, Multer, Prisma and JSON errors into `{ success: false, message, errorSources }`. Unknown errors become a generic 500; `stack` is included only in development.
- `req_validator()` replies by itself with status 400 and `{ message, errors: [{ field, msg }] }`.

## Roles and access

| Role | How it is created |
| --- | --- |
| `CUSTOMER` | Public signup (default) |
| `OWNER` | Public signup with `role: "OWNER"` |
| `ADMIN` | Only `npm run seed:admin`; signup rejects it |

`auth()` allows any logged-in user, `auth(Role.ADMIN)` restricts by role. It verifies the access token, then loads the account from the database, so blocking a user or changing a role takes effect immediately. Status codes: 401 = not logged in, 403 = blocked or wrong role. Admin accounts cannot be blocked or deleted through the API.

## Auth flow

| Token | Secret | Lifetime | Used for |
| --- | --- | --- | --- |
| Access | `JWT_ACCESS_SECRET` | 30 minutes | `Authorization: Bearer <token>` |
| Refresh | `JWT_REFRESH_SECRET` | 7 days | `POST /auth/refresh` |
| OTP | `JWT_AUTH_SECRET` | 10 minutes | `token` header (or `Authorization`) |

- **Signup:** `signup` → OTP email + OTP token → `verify-otp` → account verified → `login`.
- **Password reset:** `forgot-password` → OTP email + OTP token → `verify-otp` → `reset-password` with the same OTP token. The request is deleted afterwards, so it works once.
- **Google login:** `POST /auth/login/social` verifies the Firebase ID token against Google's public keys (`utils/firebase.ts`, no service account needed) and accepts only the Google provider, then finds the account by `googleId`, or links the one with the same email, or creates one with the chosen role (default `CUSTOMER`). Linking an account whose email was never verified drops its password and role, because someone else may have created it. Connected accounts get `isSocial: true`: password login, forgot-password and change-password then answer 400. Their Google picture is stored with an empty `key`.
- **OTP rules:** stored hashed, valid 10 minutes, 5 attempts, and a new code replaces the previous one of the same type.
- **Passwords:** bcrypt with `PASSWORD_PEPPER` added. Changing the pepper makes every existing password invalid.
- Refresh tokens are not stored, so a password change does not end existing sessions.

## Email queue (BullMQ)

```
otp.service → addEmailJob() → Redis "email" queue → email.worker → sendEmail() → SMTP
```

- Producer: `src/queues/email.queue.ts`; job names in `queues/jobs.name.ts`.
- Consumer: `src/workers/email.worker.ts`. A worker only runs if it is imported in `workers/index.ts`.
- Defaults: 3 attempts, exponential backoff from 2 seconds, completed jobs removed, last 100 failed jobs kept.
- Always use `addEmailJob()`, not `emailQueue.add()`: when Redis is down BullMQ waits forever, while the helper returns 503 after 5 seconds.
- The connection is `connectionInfo` in `src/redis/index.ts` (`maxRetriesPerRequest: null` is required by BullMQ).
- In development without SMTP credentials, the worker prints the email text to the console.

## Data layer

- Schema: `prisma/schema/schema.prisma` (`prisma.config.ts` points at the folder, so it can be split into several files). The client is generated to `generated/prisma`; import it from there, never from `@prisma/client`.
- `src/shared/prisma.ts` is the only client instance.

```
User 1─1 Auth                 password, role, isActive, isVerified
User 1─1 ProfilePicture
User 1─n Otp
User 1─n Car        (owner)    1─n CarPicture
User 1─n Booking    (customer) n─1 Car
Booking 1─1 Payment            n─1 User (customer)
```

- `Auth` is separate from `User` so the password hash is not loaded by default. Never return the whole `auth` relation; select fields as `publicUser` does in `user.service.ts`.
- `Car.rate` is the price per hour. `Booking.status`: `PENDING`, `CONFIRMED`, `CANCELED`, `COMPLETED`. `Payment.status`: `PENDING`, `PAID`, `FAILED`, `CANCELED`, `REFUNDED`.

To keep in mind when building the booking and payment APIs:
- Bookings must not overlap. The database does not enforce it: `createBooking` locks the car row (`SELECT ... FOR UPDATE`) in a transaction, then checks for `PENDING` or `CONFIRMED` bookings in the period. Car deletion takes the same lock and refuses while such bookings exist. Any new code that creates bookings or reopens a canceled one must take the lock too.
- `Booking.amount` is calculated by the server when the booking is made; later changes of the car's rate do not change it.
- Deleting a user cascades to their cars, bookings and payments, including the payment history. `DELETE /users/delete-account` already does this.
- Amounts are `Float`, which can cause rounding errors; `Decimal` is safer for money.

## File uploads

Profile and car pictures are saved on the server's disk by `localImageUpload()` in `utils/localUpload.ts` (5 MB; PNG, JPEG, WebP; random names) under `public/uploads/users` and `public/uploads/cars`, and served at `/uploads/...`. The database stores `url` (built from `SERVER_URL`) and `key` (the path under `public/uploads`). Replacing a profile picture, removing a car picture, or deleting a user or car deletes the old files; so does a request that fails after the upload. There is no cloud storage: every upload goes through `localImageUpload()`. Back up `public/uploads` with the database, and keep it on a persistent volume when deploying.

The whole `public/` folder is served as static files from the site root (`src/index.ts`), so the Stripe return pages work at `/payment-success.html` and `/payment-cancel.html`. Files there need no login, and the email templates in `public/view` are reachable too: never put anything private in `public/`.

## Configuration

- App settings are read in `src/config/index.ts`. The server refuses to start without `DATABASE_URL`, `PASSWORD_PEPPER` and the three JWT secrets. Exceptions that read `process.env` directly: `prisma.config.ts` and the `ADMIN_*` values in `scripts/seedAdmin.ts`.
- `CLIENT_URL` is the comma-separated CORS allow-list.
- Required services: PostgreSQL and Redis. Optional: SMTP (Gmail) and Google login (`FIREBASE_PROJECT_ID`; without it the endpoint returns 503).
- Rate limits are counted in memory per route and IP, so they reset on restart and are not shared between several instances.
