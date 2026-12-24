# Project Structure

How the parts work together is described in [ARCHITECTURE.md](ARCHITECTURE.md).

```
src/
  server.ts          Starts the HTTP server, handles graceful shutdown
  index.ts           Express app: middleware, CORS, /api/v1 mount, imports workers
  routs.ts           moduleRoutes[] — module routers are registered here
  config/            Reads and checks environment variables
  error/             AppError + Multer/Prisma error mappers
  helper/            pagination.helper (page, limit, sort allow-list, meta)
  interface/         Shared TypeScript types
  middleware/        auth (JWT + role), rateLimiter, parseData, req_validation,
                     globalErrorhandler, notfound
  modules/<name>/    Feature modules (see below)
  queues/            BullMQ producers (*.queue.ts) + jobs.name.ts
  workers/           BullMQ consumers (*.worker.ts); index.ts imports the active ones
  redis/             index.ts (connectionInfo for BullMQ)
  scripts/           seedAdmin.ts (npm run seed:admin)
  shared/            prisma.ts (PrismaClient singleton), pick.ts
  utils/             catchAsync, sendResponse, localUpload (every upload: multer to public/uploads, URLs, cleanup), mailSender,
                     otpGenerator, password (hash + compare)
prisma/
  schema/            schema.prisma — all models and enums
  migrations/        SQL migrations
prisma.config.ts     Prisma CLI config (schema folder, database URL)
generated/prisma/    Generated Prisma client (gitignored) — import from here
types/express/       Adds req.user to the Express Request type
public/              Served as static files from the site root (e.g. /payment-success.html): anything put here is public
public/*.html        Pages Stripe returns to (PAYMENT_SUCCESS_URL, PAYMENT_CANCEL_URL)
public/view/         HTML email templates ({{otp}}, {{email}}); also reachable at /view/...
public/uploads/      Uploaded images (gitignored), served at /uploads
docs/                This documentation
```

## Module layout

Each `src/modules/<name>/` follows:

| File | Role |
| --- | --- |
| `<name>.rout.ts` | Route definitions and middleware chain |
| `<name>.controller.ts` | Thin handlers wrapped in `catchAsync`, reply via `sendResponse` |
| `<name>.service.ts` | Business logic and Prisma access |
| `<name>.validator.ts` | express-validator chains (paired with `req_validator()`) |

| Module | Base path | Contains |
| --- | --- | --- |
| `auth` | `/api/v1/auth` | Signup, login, refresh, forgot, reset and change password. `auth.utils.ts` creates and verifies tokens |
| `otp` | under `/api/v1/auth` | Sends and verifies OTPs. Has no router: its routes are in `auth.rout.ts` |
| `user` | `/api/v1/users` | Own profile; admin list (customers and owners only), details, block, switch role (`PATCH /role/:id`, CUSTOMER ⇄ OWNER only, see `updateRole`) and delete |
| `car` | `/api/v1/cars` | Add, edit and delete cars. `CAR_FIELDS` in `car.validator.ts` is the allow-list the service writes |
| `stats` | `/api/v1/stats` | `GET /admin` (ADMIN): user, car, booking and payment totals and users joined in each of the last 12 months (UTC, admins not counted) |
| `booking` | `/api/v1/bookings` | Create, list, view and change the status of bookings. Status rules are in `updateBookingStatus` in `booking.service.ts` |
| `payment` | `/api/v1/payments` | Stripe checkout (`checkoutPayment`, used by booking), `GET /confirm-payment` (Stripe returns here), and `GET /` (ADMIN): every payment with its customer and booked car, `status` filter |

Naming: route files and variables use `rout`, not `route`. The OTP validator is `otp.validation.ts`.

## Prisma models (`prisma/schema/schema.prisma`)

- **Accounts:** User, Auth, Otp, ProfilePicture — enums Role, OtpType
- **Cars:** Car, CarPicture — enums CarType, DriveType
- **Bookings:** Booking — enum BookingStatus
- **Payments:** Payment — enum PaymentStatus

## Adding things

**A module**
1. Create `src/modules/<name>/` with the four files above.
2. Register its router in `moduleRoutes` in `src/routs.ts`.

**A model or field**
1. Edit `prisma/schema/schema.prisma`.
2. Run `npm run db:migrate -- --name <what_changed>`, which also regenerates the client.

**A background job**
1. Add its name to `src/queues/jobs.name.ts`.
2. Create `src/queues/<name>.queue.ts` and `src/workers/<name>.worker.ts`.
3. Import the worker in `src/workers/index.ts`, and close the worker and queue in `src/server.ts`.
