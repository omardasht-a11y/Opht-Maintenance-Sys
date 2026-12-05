# Opht Maintenance Sys

Cloud-hosted maintenance management system (CMMS) for a biomedical service company specializing in ophthalmology devices. Next.js 15 + TypeScript on Vercel, PostgreSQL on Neon, Drizzle ORM, Auth.js with role-based access control, and an append-only audit trail (ISO 13485-style record keeping).

## Roles

| Role | Permissions |
|---|---|
| Admin | Everything, including user management and the audit log |
| Service Manager | Clients, sites, devices, work orders, contracts and invoicing |
| Technician | Read access to clients, sites, devices |

## Setup (development)

1. Install dependencies: `npm install`
2. Create a Neon project at [neon.tech](https://neon.tech) (free tier) and copy its connection string.
3. `cp .env.example .env.local` and fill in `DATABASE_URL` and `AUTH_SECRET` (generate with `openssl rand -base64 32`).
4. Push the schema: `npx drizzle-kit push`
5. Create the first admin (never hardcoded, always from environment variables):
   `ADMIN_NAME="Your Name" ADMIN_EMAIL="you@example.com" ADMIN_PASSWORD="a-long-password" npm run create-admin`
6. `npm run dev` and open http://localhost:3000

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run create-admin` — create the first admin user (env-driven)
- `npx drizzle-kit push` — apply schema to the database
- `npx drizzle-kit generate` — generate SQL migrations

## Project layout

- `src/db/schema.ts` — Drizzle schema (source of truth for the database)
- `src/db/audit.ts` — append-only audit trail helper
- `src/lib/rbac.ts` — role/permission matrix; every server action re-checks here
- `src/auth.ts` — Auth.js v5 configuration (credentials + bcrypt)
- `src/app/(app)/` — authenticated application routes
- `scripts/` — setup scripts

## Preventive maintenance

- **PM templates** (`/pm-templates`): curated checklists per device category, versioned. Every edit bumps the version; completed checklists keep the version they were executed against (document control).
- **PM plans** (`/pm-plans`): tie a device model to a template and an interval in days. Creating a plan schedules every in-service device of that model; changing the interval reschedules open occurrences.
- **PM schedule** (`/pm`): per-device occurrences with derived status (scheduled / due / overdue / in progress / completed). Due occurrences generate preventive work orders.
- **Checklists on preventive work orders**: every required item needs a pass/fail/N-A result before the work order can be resolved. Results store the template version and the recording user.
- **Recurrence**: closing a preventive work order completes its occurrence and schedules the next one one interval later.

## Calibration

- **Reference standards** (`/reference-standards`): the traceability chain — instrument, certificate number, certificate expiry, with valid / expiring-soon / expired badges.
- **Calibration records** (`/calibrations`): device, optional work-order link, reference standard, measured values (parameter, measured, expected, tolerance), pass/fail, performed date, next due. Each record snapshots the standard's certificate number and expiry as they stood on the calibration date.
- **Expiry enforcement**: a calibration performed against a standard whose certificate had already expired cannot be recorded as passed; the server rejects it.
- **Certificates**: every record has a generated PDF certificate at `/calibrations/[id]/certificate`, with company header, device facts, traceability section, measured-value table and signature footer.
- **Next-due tracking**: the daily cron digest includes calibrations that are due or overdue (latest record per device decides).

## Daily PM cron

`GET /api/cron/pm` (see `vercel.json`, 06:00 UTC daily) generates work orders for due occurrences and emails a digest to active admins and service managers. It requires `CRON_SECRET` in the environment; Vercel Cron sends it automatically as a Bearer token.

## Spare parts inventory

- **Parts catalog** (`/parts`): name, unique part number, manufacturer, default unit cost (USD) and a minimum-stock reorder point, with a low-stock badge when total on-hand falls to or below it.
- **Stock locations** (`/stock/locations`): a warehouse and one location per service van; locations are deactivated, never deleted.
- **Movement ledger** (`/stock`): every receipt, consumption and adjustment is an appended row with a signed delta and the resulting quantity; stock levels are derived from it and kept in step atomically. Consumption that would drive a level negative is rejected.
- **Work-order consumption**: adding a catalog part to a work order can consume it from a chosen location, writing a work-order-linked movement in the ledger. Free-text part lines stay possible for one-off consumables.
- **Daily digest**: the PM cron email lists parts at or below their minimum stock.

## Contracts and invoicing

- **Labor rates** (`/labor-rates`): named roles with an hourly USD price; exactly one is the default. A contract can override the rate for its devices.
- **Contracts** (`/contracts`): per-device maintenance contracts for one client. A contract covers devices (each with its own periodic fee, defaulting to the contract's default), bills every N months, and moves draft → active → terminated. Only active contracts generate fee periods, and a contract needs at least one device before it can be activated.
- **Invoices** (`/invoices`): the builder for a client collects their resolved/closed work orders (labor hours × rate plus parts, editable before issuing) and every fully elapsed, unbilled contract fee period, plus optional manual lines. Issuing numbers the invoice sequentially (`INV-000001`), snapshots the VAT rate from Settings, claims the work orders atomically (closed ones move to the terminal *invoiced* status), and totals everything in USD.
- **Voiding and payment**: a voided invoice keeps its number and lines for the audit trail but releases its work orders and fee periods for billing again; billability is always derived, never stored. Paid invoices cannot be voided.
- **PDF**: every issued invoice has a generated PDF at `/invoices/[id]/pdf` with the company header from Settings, line items, VAT and totals.
- **Traceability**: every invoice line records what it bills — the work order, the device and the contract fee period it covers — so an invoice can always be traced back to the maintenance records behind it.

## Client portal, tickets and photos

- **Portal accounts**: client users sign in with the same login page and land in their own app at `/portal` (overview, devices, work orders, tickets, invoices), scoped to their organization. Staff are redirected to the staff app and vice versa. Accounts reach the portal three ways: an admin creates the user, an admin generates an invite link (`/portal-users`), or anyone self-registers at `/register`. Invited sign-ups are approved immediately; open self-registrations start **pending** and cannot sign in until an admin approves them (and assigns their organization if they registered without an invite).
- **Tickets**: clients submit maintenance tickets (`TKN-000001`) with title, description, device, priority and up to 5 photos. Staff triage them at `/tickets`, comment, and change status through the state machine (open → in progress → resolved → closed, reopen allowed). Clients can comment, close their ticket, and reopen a resolved one.
- **Photos**: uploaded directly from the browser to Backblaze B2 with a 10-minute presigned PUT URL; the server never proxies bytes. The server records the attachment only after confirming the object exists in the private bucket, and enforces ≤5 photos, ≤10 MB, JPEG/PNG/WebP/HEIC. Downloads go through `/api/attachments/[id]`, which checks the caller (staff see everything, clients only their organization's) and redirects to a 5-minute presigned GET.
- **Ticket ↔ work order linkage**: converting a ticket creates a work order linked in both directions. Resolving or closing the work order mirrors the status onto the ticket (with an event and a client email); the ticket cannot be closed independently while the work order is still open.
- **Email notifications** (Resend, best-effort): staff get a new-ticket email; the reporter gets a confirmation and a status-update email on every staff status change and conversion.
- **Full visibility**: the portal shows clients the complete work-order record for their devices, internal notes included, plus their invoices with line items.

## Offline PWA (technicians)

- **Installable app**: `public/manifest.webmanifest` + icons; install from the browser menu on Android (Add to Home Screen on iOS). `public/sw.js` keeps pages and assets the technician has visited available offline (network-first, cache fallback, `/offline` as last resort). The sync endpoint is never cached.
- **Offline writes**: status changes, notes, time entries, parts and PM checklists on a work order submit through `useQueuedAction`. Online it calls the server action as usual; offline (or if the connection drops mid-request) the entry is queued in IndexedDB (Dexie) with a client-generated UUID and a "queued to sync" confirmation.
- **Sync engine** (`src/lib/offline/`): replays the outbox in creation order to `POST /api/sync` on reconnect, on a 30 s interval, and after each queued entry. Applied and duplicate ops clear; rejected ops move to a visible "rejected" list with the server's reason and a queue-again/discard choice. A 401 keeps the queue and asks for a new sign-in.
- **Idempotency**: the server records every applied client op id in `sync_log`; a retried batch returns "duplicate" instead of applying twice. Business rules are not duplicated: the replay endpoint calls the same server actions the online forms use, so permissions, the status machine, checklist enforcement, stock consumption and audit logging are identical on both paths.
- **Tests**: `npm test` (Vitest) covers the op contract, the engine's queue behavior (network failure, rejection, duplicates, partial results) and server-side idempotency.

## Conventions

- No hardcoded business data anywhere: all master data is entered through the app or imported.
- Business tables are never hard-deleted; decommissioning is a status change.
- Every create/update/status change writes to `audit_log` with actor, old and new values, and source.
