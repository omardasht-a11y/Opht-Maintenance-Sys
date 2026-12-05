# Opht Maintenance Pro: System Plan

## Overview

Opht Maintenance Pro is a cloud-hosted maintenance management system (CMMS) for a biomedical service company specializing in ophthalmology devices: phaco machines, surgical microscopes, lasers, tonometers, autorefractors, OCT and similar equipment. The company's technicians maintain devices across multiple client sites (clinics and hospitals). The system tracks every device, every service event, every spare part, and every calibration, producing records that satisfy ISO 13485-style quality requirements.

Architecture: a TypeScript full-stack web application on Vercel with a serverless PostgreSQL database on Neon, plus an offline-capable progressive web app (PWA) for field technicians. English-only interface. Built and maintained by a solo developer, so the stack favors one language end to end, managed services over self-hosted infrastructure, and strong type safety from database to UI.

## Technology stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 15 (App Router) + TypeScript | Full-stack in one codebase; Vercel's native platform; server components + API routes |
| UI | Tailwind CSS + shadcn/ui + TanStack Table | Professional, accessible UI without design overhead |
| Database | PostgreSQL on Neon | Serverless Postgres, branching for dev/staging/test, scales to zero |
| ORM | Drizzle ORM + Drizzle Kit | Type-safe schema shared with the app, SQL-like, lightweight, official Neon pairing |
| Auth | Auth.js (NextAuth v5) + custom RBAC | Session auth with role-based access control, no vendor lock-in |
| Offline sync | Custom Dexie.js (IndexedDB) sync engine | Free services only; built in-house with its own test suite (see Offline and sync) |
| Background jobs | Inngest | Scheduled PM reminders, escalations, report generation; reliable retries on serverless |
| PDF | react-pdf (pdf-lib for certificates) | Service reports, calibration certificates, PM checklists |
| File storage | Backblaze B2 | Free tier without credit card: 10 GB storage, 3x monthly egress free, S3-compatible API |
| Email | Resend | Notifications, PM due alerts, work-order assignments |
| Monitoring | Sentry + Vercel Observability | Error tracking, performance, audit of failures |
| Testing | Vitest (unit) + Playwright (E2E) | Critical paths tested: work-order lifecycle, sync, audit trail |
| CI/CD | GitHub Actions + Vercel deployments | Preview deploys per branch, migrations gated in CI |

Deliberately excluded: SignalR-style WebSockets (Vercel serverless does not host persistent connections; Inngest + polling covers notifications), and any self-managed servers.

## Core modules

1. **Client and site management.** Client organizations, their sites, contacts, and service-level agreements (response times, contract type).
2. **Device registry.** Every device: manufacturer, model, serial number, client site, installation date, warranty, service contract, status (in service, under repair, decommissioned), full service history, and document attachments (manuals, certificates). Launch data comes from CSV import plus manual entry.
3. **Corrective maintenance.** Work orders with fault reports, triage, parts used, labor time, resolution notes, and technician sign-off. Status lifecycle: open, assigned, in progress, awaiting parts, resolved, closed, invoiced. Client tickets enter here as work orders.
4. **Preventive maintenance.** PM plans per device model (curated checklist templates, interval in days or usage hours), automatic scheduling, due/overdue alerts, PM completion records.
5. **Calibration and testing.** Calibration records with full reference-standard traceability, measured values vs. tolerance, pass/fail, calibration certificates, and next-due tracking. A calibration with an expired reference standard cannot pass.
6. **Spare parts inventory.** Parts catalog, stock levels per warehouse/van, minimum-stock alerts, parts consumption linked to work orders, supplier and purchase records, cost tracking in USD.
7. **Contracts and invoicing.** Service contracts per client/device, PM visit schedules from contracts, labor and parts billing, and final invoices generated in the system with sequential invoice numbering, in USD. Tax treatment to be confirmed before this phase.
8. **Client portal.** Client users log in to their own data only: devices, service history, upcoming PM visits, invoices, and a ticket form to request maintenance (with photos and fault description), which creates a work order visible to the service team.
9. **Reporting.** Device uptime, MTBF/MTTR, PM compliance rate, cost per device/client, technician workload, calibration due forecast. Exportable as PDF/CSV.
10. **Notifications.** Email and in-app: PM due, calibration overdue, contract expiry, low stock, work-order assignment, ticket received and status updates for clients.

## Data model

Core entities (Drizzle schema, PostgreSQL):

- **clients** → **sites** → **devices** (a device belongs to one site; sites belong to a client)
- **device_models** (manufacturer, model, device category, default PM plan template) → referenced by **devices**
- **tickets** (client user, device, fault description, photos, status) → converted into **work_orders** with a link kept for traceability
- **work_orders** (device, fault report, priority, status, assigned technician) → **work_order_events** (status changes, notes, time entries) and **work_order_parts** (parts consumed with quantities and cost)
- **pm_plans** (device model or device, interval, checklist template) → **pm_schedules** (generated occurrences) → completed as **service_records**
- **calibration_records** (device, reference standard used, measured values JSON, tolerance, result, technician, certificate PDF)
- **reference_standards** (instrument, certificate number, certificate PDF, expiry date) → checked by calibration records
- **parts** → **stock_levels** (per location: warehouse, technician van) → **stock_movements** (receipt, consumption, adjustment)
- **contracts** (client, devices covered, SLA terms, billing terms) → **contract_devices** → **invoices** (sequential numbering, USD amounts, line items from labor and parts)
- **client_users** (linked to a client organization, portal role) alongside **users** (internal roles)
- **users** (role, site assignments) and **audit_log** (see Compliance)
- **attachments** (polymorphic: device, work order, ticket, calibration record)

Every mutable business table carries created_at, updated_at, created_by, updated_by. All monetary values are USD.

Every mutable business table carries created_at, updated_at, created_by, updated_by. Monetary values in a single currency decided at launch (see Open questions).

## Roles and permissions

| Role | Can do |
| --- | --- |
| Admin (company owner) | Everything: clients, users, contracts, pricing, all records, audit log |
| Service manager | Create/assign work orders, manage PM plans and schedules, approve closings and calibrations, view all reports |
| Technician | View assigned work orders, record service on site (offline capable), consume parts, complete PM checklists and calibrations, sign their records |
| Client | Portal only: view own devices, service history and upcoming PM visits; create maintenance tickets with photos and fault descriptions |

Permissions enforced in middleware and re-checked in every server action; technicians see only devices at sites they are assigned to, and clients see only their own organization's data. All role changes are audit-logged.

Permissions enforced in middleware and re-checked in every server action; technicians see only devices at sites they are assigned to. All role changes are audit-logged.

## Offline and sync architecture

Technicians work at client sites with poor connectivity, so the technician experience is an offline-first PWA:

- The PWA (Serwist service worker) caches the app shell and the technician's assigned work: today's work orders, device records for those sites, PM checklists, parts catalog for their van stock.
- Field entries (status changes, checklist results, calibration values, parts consumption, photos, signature) are written to a local IndexedDB queue with client-generated UUIDs, never blocking on the network.
- A sync engine built in-house on Dexie.js pushes the queue and pulls updates when connectivity returns. Free by design, at the cost of owning the hardest code in the project; it gets its own test suite and a field-testing phase. Conflict rule: last-write-wins per field, with server-side validation on sync.
- Conflict rule: server is authoritative for stock levels (validated at sync, technician notified on rejection); field entries are append-only events, so conflicts are rare by design.
- Photos and signatures captured offline are stored locally and uploaded with the synced record.
- Installable on Android (and iOS via Add to Home Screen); camera used for device photos and fault documentation.

## Compliance and audit

ISO 13485-style requirements shape the data layer, not just features:

- **Immutable audit trail.** An append-only audit_log table records every create, update, delete, status change and sign-off: who, what, when, old/new values, source (web or synced device). Business tables are never hard-deleted; decommissioning and voiding are status changes.
- **Electronic sign-off.** Work-order closure, PM completion and calibration results require technician confirmation with a recorded timestamp and authenticated identity; calibration results additionally require service-manager approval.
- **Calibration traceability.** Each calibration record links the reference standard used, its own certificate and expiry; a calibration with an expired reference standard cannot be recorded as passed.
- **Document control.** PM checklist templates and service procedures are versioned; a completed record stores the template version it was executed against, so historical records remain reproducible.
- **Record integrity.** Database enforced foreign keys, CHECK constraints on critical values, and Neon point-in-time restore plus scheduled logical backups as disaster recovery.
- **Access control.** Session-based auth, RBAC on every server action, and session revocation on role change.

This is documentation-grade record keeping for a service organization; it is not a claim of regulatory certification, which is a company-level process.

## Development roadmap

Phases sized for one developer; each ends with something usable:

1. **Foundation (weeks 1-2) — done.** Next.js + Drizzle + Neon setup, auth with roles and RBAC, client/site/device-model/device registry CRUD with CSV import, append-only audit log.
2. **Corrective maintenance (weeks 3-5) — done.** Work-order lifecycle with status machine, events, parts and labor, PDF service report, email notifications (Resend), company settings for report headers, sequential work-order numbering.
3. **Preventive maintenance (weeks 6-7) — done.** Versioned checklist templates per device category, PM plans per device model with per-device schedules, derived due/overdue status, daily cron (Vercel Cron, free) generating work orders and emailing a digest, PM checklists with required-item enforcement before resolution, automatic recurrence on closure. Inngest replaced by Vercel Cron: free, no extra account, sufficient for a daily sweep.
4. **Calibration (week 8) — done.** Reference-standards registry with certificate expiry tracking, calibration records with measured values and pass/fail, snapshot of certificate data at calibration time, server-side enforcement that an expired standard cannot yield a pass, generated PDF calibration certificates, next-due tracking in the daily digest.
5. **Inventory (weeks 9-10) — done.** Parts catalog with unique part numbers and reorder points, stock locations (warehouse + vans, deactivate-only), append-only movement ledger with signed deltas and resulting quantities, atomic stock-level updates with negative-balance rejection, work-order consumption of catalog parts from a chosen location, low-stock badges and low-stock lines in the daily digest.
6. **Offline PWA (weeks 11-13) — done.** Installable manifest + hand-written service worker (Serwist dropped: its webpack plugin does not apply to Turbopack builds, same reasoning as the Inngest swap). Dexie.js outbox with client-generated UUIDs; work-order status changes, notes, time, parts and PM checklists queue offline and replay to a new /api/sync endpoint that calls the same server actions, so business rules stay single-sourced. Idempotency via a sync_log table (retries return "duplicate"). Rejected ops surface in a sync indicator with reasons and a queue-again choice. Vitest suite (22 tests) covers the op contract, engine behavior and server idempotency. Field testing on a real phone at a real site remains a deployment-time activity. Photos/attachments deferred to phase 8, where the Backblaze B2 attachments module lands with the client portal.
7. **Contracts and invoicing (weeks 14-15) — done.** Labor rates with a single enforced default; per-device contracts (draft → active → terminated, per-device periodic fees, optional labor-rate override); a billing engine that derives billable work orders and due fee periods (never stored, so voiding releases them automatically); an invoice builder that collects a client's resolved work orders (editable hours and rates, contract-rate resolution per device), elapsed contract fee periods and manual lines; issue assigns a sequential INV- number, snapshots the configurable VAT rate from Settings, claims work orders atomically (closed → invoiced) and totals in USD; void keeps the record for audit and releases its work orders; mark-paid; generated PDF invoices with the company header; every line traces back to its work order, device and fee period. Reporting (KPIs) moved to a later pass; the user asked for a full real-life invoices and contracts system, which this delivers.
8. **Client portal, tickets and photos (weeks 16-17) — done.** Client users sign in and land in their own portal at /portal (overview, devices, work orders, tickets, invoices) scoped to their organization; staff routes redirect them back and vice versa. Accounts arrive three ways: admin-created, admin invite links (/portal-users with expiry and revoke), or open self-registration at /register — invited sign-ups approved immediately, open ones pending until an admin approves (and assigns their organization). Tickets (TKN- numbering) submitted from the portal with title, description, device, priority and up to 5 photos uploaded directly from the browser to Backblaze B2 via 10-minute presigned PUTs; the server records an attachment only after confirming the object exists in the private bucket and enforces ≤5 photos, ≤10 MB, JPEG/PNG/WebP/HEIC. Downloads go through a permission-checked /api/attachments/\[id\] that redirects to 5-minute presigned GETs. Staff triage tickets at /tickets with comments, the status machine and a convert-to-work-order action linking both records in both directions; resolving or closing the work order mirrors onto the ticket with an event and client email. Resend notifications: staff new-ticket alert, client confirmation and status updates. The portal shows clients the full work-order record including internal notes, plus their invoices with line items. Resolved in this phase: portal accounts "all, and the client can register too"; photos "direct presigned upload"; emails "yes, via Resend"; portal visibility "everything including internal notes".
9. **Hardening (week 18).** E2E test pass, backup/restore drill, Sentry review, production cutover.

Offline sync is placed after the core modules so the sync schema covers real workflows rather than guesses; the client portal comes last among features so it exposes a finished system.

Offline sync is placed after the core modules so the sync schema covers real workflows rather than guesses.

## Decisions (resolved)

1. **Offline sync:** free services only, so a custom Dexie.js (IndexedDB) sync queue built in-house. No paid sync platform.
2. **Billing:** final invoices generated in the system, in USD, with sequential invoice numbering. Resolved in phase 7: configurable VAT rate snapshotted at issue time; per-device contracts with periodic fees; labor billed through all three mechanisms (default labor rate from Settings-level labor rates, per-contract rate override, manual lines).
3. **Device master data:** CSV import at launch plus manual entry, with PM checklist templates curated per device category.
4. **Client portal:** a must-have. Clients log in to see their devices, service history and upcoming PM visits, and can create maintenance tickets that become work orders. Resolved in phase 8: accounts via admin creation, invite links and open self-registration (pending until approved); photos upload directly from the browser to Backblaze B2 with presigned URLs; ticket events email through Resend; clients see the full record including internal notes.
5. **Calibration:** full traceability. Reference standards and their certificates are tracked, with expiry checks enforced before a calibration can pass.
