# Car Rental (Backend)

The API of the car rental platform: owners list cars, customers book and pay for them (Stripe), admins manage users. Express + TypeScript + Prisma (PostgreSQL) + BullMQ (Redis). Three roles: `ADMIN`, `OWNER`, `CUSTOMER`.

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
| GET | `/users?searchTerm&role&page&limit&sortBy&sortOrder` | Admin. Customers and owners only (admins are not listed); `role`: `CUSTOMER` or `OWNER` |
| GET | `/users/:id` | Admin |
| PATCH | `/users/status/:id` | Admin. `{ "status": false }` blocks the user, `true` unblocks. Not for admin accounts |
| PATCH | `/users/role/:id` | Admin. `{ "role": "CUSTOMER" \| "OWNER" }`. Refused for admins (403), for an owner who still has cars and for a customer with `PENDING` or `CONFIRMED` bookings (409) |
| DELETE | `/users/delete-account/:id` | Admin |

### Cars

| Method | Path | Access | Body |
| --- | --- | --- | --- |
| POST | `/cars` | Owner | multipart/form-data: `data` (JSON string) + `images` (1 to 10 PNG, JPEG or WebP files, 5 MB each). In `data`, `title, rate, brand, model` are required. Optional: `description`, `car_type` (`BUS`, `TRUCK`, `HIACE`, `MINI_CAR`), `drive_type` (`LEFT_HAND`, `RIGHT_HAND`), `body_type, engine, color, fuel_type, transmission, gear_box` (text), `mileage, year, seat` (numbers), `air_condition` (boolean) |
| GET | `/cars?page&limit&sortBy&sortOrder&searchTerm&carType&brand` | Anyone | Public list. `carType` and `brand` take comma-separated values |
| GET | `/cars/my-cars?page&limit&sortBy&sortOrder` | Owner | The logged-in owner's cars. `sortBy`: `createdAt` (default), `rate`, `title` |
| GET | `/cars/:id` | Anyone | Car details with its pictures and the owner's `id, name, picture`. 404 if it does not exist |
| PATCH | `/cars/:id` | Owner of the car, admin | Same multipart format. Any of the fields above, new `images`, or `dltCar: [{ carId: <picture id> }]` to remove pictures; at least one. The car must keep at least one picture. `null` clears an optional field |
| DELETE | `/cars/:id` | Owner of the car, admin | Refused with 409 while the car has a `PENDING` or `CONFIRMED` booking |

### Bookings

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/bookings` | Customer | `carId, fromDate, toDate, contactName, contactPhone`. Dates are ISO 8601; `fromDate` in the future (at most 365 days ahead), 1 hour to 30 days long. `amount` = car `rate` × started hours, calculated by the server. Also creates a `PENDING` payment and a Stripe Checkout session; `data` is the checkout URL. 409 if the period overlaps a `PENDING` or `CONFIRMED` booking, or the car has no rate |
| GET | `/bookings?status&carId&customerId&page&limit&sortBy&sortOrder` | Admin | Every booking |
| GET | `/bookings/my-bookings?status&carId&page&limit&sortBy&sortOrder` | Customer | Own bookings |
| GET | `/bookings/car-bookings?status&carId&page&limit&sortBy&sortOrder` | Owner | Bookings of own cars |
| GET | `/bookings/car/:carId` | Anyone | `[{ fromDate, toDate }]` of the car's upcoming `PENDING` and `CONFIRMED` bookings |
| GET | `/bookings/:id` | Customer, car owner, admin | |
| PATCH | `/bookings/:id/status` | Car owner, admin | `{ status }`, see the rules below |

`status` filters take comma-separated values. `sortBy`: `createdAt` (default), `fromDate`, `toDate`, `amount`. Each booking comes with `car { id, title, brand, model, rate, ownerId, pictures (first) }`, `customer { id, name, email, phone, picture }` (only the customer, the car's owner and admins can see a booking) and `payment { id, status, amount, tranId, createdAt }` or `null` while unpaid.

Status changes: `PENDING` → `CONFIRMED` or `CANCELED`; `CONFIRMED` → `CANCELED` or `COMPLETED`; `CANCELED` and `COMPLETED` are final. Customers cannot change a booking (403). The car's owner can only confirm or cancel, at any time. Only admins can mark a booking `COMPLETED`; admins can make any of these changes at any time. A change that loses a race with another one answers 409.

### Payments

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/payments/confirm-payment?sessionId` | Stripe redirect | Stripe Checkout's `success_url`. Reads the payment from the session's `client_reference_id`, marks it `PAID` only if the session is complete, paid, and for the payment's amount in USD, then redirects to `BASE_URL + PAYMENT_SUCCESS_URL`; every other outcome redirects to `BASE_URL + PAYMENT_CANCEL_URL`. Repeated calls are harmless |
| GET | `/payments?status&page&limit&sortBy&sortOrder` | Admin | Every payment with `customer { id, name, email, phone, picture }` and `booking { id, fromDate, toDate, status, car { id, title, brand, model, pictures (first) } }`. `sortBy`: `createdAt` (default), `amount` |

The two result pages (`public/payment-success.html`, `public/payment-cancel.html`) link back to the website: `src/index.ts` fills in their `{{clientUrl}}` from the first `CLIENT_URL` origin.

### Stats

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/stats/admin` | Admin | `users { total, customers, owners }`, `cars { total }`, `bookings { total, pending, confirmed, completed, canceled }`, `payments { received, paidCount, pendingCount, refunded }` (USD; `received` counts `PAID` only) and `usersJoinedByMonth: [{ month: "YYYY-MM", count }]` for the last 12 months (UTC, admins not counted) |

Stripe settings: `STRIPE_API_SECRET`, and `BASE_URL` = this server's public origin (the return URL is built from it).

Car pictures are saved on the server's disk in `public/uploads/cars/` and served at `/uploads/cars/<file>` (outside `/api/v1`). Their URL starts with the origin of `SERVER_URL`, so set it to an address the frontend can reach. Removed pictures and deleted cars delete their files, and so does a request that fails after the upload. Fields not listed are ignored, so `ownerId` always comes from the access token.

## Structure

```
prisma/schema/        # database schema
src/
  config/             # environment variables (required ones are checked at startup)
  middleware/         # auth(roles), rate limiter, validation, error handler
  modules/
    auth/  otp/  user/  car/  booking/  payment/  stats/   # rout -> validator -> controller -> service
  redis/              # Redis connection used by BullMQ
  queues/             # BullMQ queues + job names
  workers/            # BullMQ workers (index.ts imports the active ones)
  scripts/seedAdmin.ts
  utils/              # mail, local uploads, passwords, responses
  routs.ts            # register new modules here
```

Restrict a route to roles with `auth(Role.ADMIN, Role.OWNER)`; `auth()` allows any logged-in user.
