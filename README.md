# Contractor Grievance Redressal Portal

Assignment 2 implementation: contractor grievance tracking with working-day SLA, clock pause/resume, automatic escalation, test clock, routing, audit trail, notifications, and dashboard.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- Prisma 7 + SQLite (`better-sqlite3` adapter)
- Vitest for tests

## Setup

```bash
npm install
$env:DATABASE_URL="file:./dev.db"; npx prisma generate
$env:DATABASE_URL="file:./dev.db"; npx prisma migrate deploy
$env:DATABASE_URL="file:./dev.db"; npx tsx prisma/seed.ts
npm run dev
```

Open http://localhost:3000.

## Demo Credentials

Password for all: `password123`

- Admin: `admin@rodic.local`
- Contractor (ABC): `contractor@abc.local`
- Contractor (XYZ): `contractor@xyz.local`
- Level 1: `l1@rodic.local`
- Level 2: `l2@rodic.local`
- Level 3: `l3@rodic.local`

## Implemented Core Requirements

- **Routing**: Admin-managed routing table `(category + package -> L1/L2/L3)`. Changes apply to new grievances only; existing grievances keep assigned officers.
- **Working-day SLA**: L1 acknowledge within 2 working days, resolve within 7. L2/L3 get 5 working days each. Skips Sundays, 2nd/4th Saturdays, and DB holidays. All times IST. Submissions after 18:00 IST count from next working day.
- **Clock pause**: `Awaiting contractor` pauses SLA clock. On contractor reply, deadline moves forward by paused working days. UI shows original and current deadline.
- **Automatic escalation**: Overdue active grievances escalate to next level with new deadline; after L3 marked `Breached`. Escalation runs on startup and periodic scheduler, uses DB idempotency (`EscalationLog` unique per grievance+fromLevel) to prevent duplicates across restarts/concurrent servers.
- **Test clock**: Admin can set/clear server test clock. All SLA/escalation logic uses `getNow()` backed by test clock setting. Setting clock triggers scheduled checks.
- **Private notes**: Officers/admin can add internal notes; contractor-facing grievance APIs filter internal notes/attachments.
- **Duplicates**: On create, same company+package+category+similar subject within 30 days returns existing match; contractor can link and submit anyway.
- **Notifications**: Status changes/escalations write IN_APP + EMAIL outbox records; Notifications screen displays them.
- **Dashboard**: Open grievances by level/category, ageing buckets (0-7, 8-15, 16-30, >30 working days), breach rate per officer, avg resolution time in working days.
- **Audit trail**: Key actions write audit logs with actor, action, entity, old/new values, timestamp.

## Panel Test Scenario Support

The system supports the described scenario via Admin Test Clock:

1. Set test clock to a Friday 17:00 IST with next Monday marked as holiday.
2. Raise grievance as contractor; verify deadline.
3. Officer requests info (Awaiting contractor), advance clock by 2 working days, contractor replies; deadline moves by 2 working days.
4. Jump past deadline, restart server/app, jump again; escalation is idempotent (one escalation per level).
5. As contractor, direct API request to another company's grievance/internal note is denied/filtered.

## Tests

```bash
npm test
```

Includes working-day calculator tests (holidays, 2nd/4th Saturdays, after-18:00, pause counting, panel scenario) and escalation idempotency test.

## Notes

- This is a pragmatic assignment implementation focused on core requirements and testability.
- Attachments are modeled in schema; UI upload/download can be extended.
- SQLite is used for easy local run; escalation idempotency is enforced via DB constraints/transactions.
