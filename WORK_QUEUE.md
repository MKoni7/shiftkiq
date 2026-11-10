# Work queue

Open items, newest last. Remove an item when its fix lands.

## Done: 3c, Manager · Review a built week (decided and built Nov 10, 2026, overnight run)

**Why this one:** `design-system/IMPLEMENTATION.md` lists Phase 3 screens 3a–3g in order. 3a, 3b and 3g are built.
3c is half done: its backend piece landed in 168e3bf ("discarding a draft can undo its build"), and that commit says
"The review screen itself is not built yet." So it's the next documented step, and it also closes the gap in the
build flow: today "Build next week" makes a draft that nobody can see as a draft, publish, or discard from the app.

**Scope** (spec: IMPLEMENTATION.md 3c, story *Screens / Manager · Review a built week*, picture
`design-system/reference/screens/Review.png`):
- `/manager/schedule?week=…` shows the review when that week's schedule is a draft.
- Banner: strategy switch from `algorithmApi.listAlgorithms()` plus Rebuild; filled / open / hours / changes summary.
- Calendar: people who differ from last week are dashed "New" (diff by day, template and person); holiday badges.
- Hours per person (scheduled / `max_hours_per_week`), Why N are open (reasons endpoint).
- Sticky footer: Discard draft (Modal, also removes the build's shifts), Save for later, Publish to workers
  (blocked while labour-rule violations exist, reason shown). Optional "post open spots when published".
- Back arrow in the top bar; "Edit in the builder" keeps the draft and opens the normal builder.

Built in 248e876. Along the way: `/shifts/open/reasons` now counts spots per slot (`open_count`, `can_post`), and
`Start Shiftkiq.bat` adds missing migration columns to an older local database (ec4db30).

## Current phase: 3d, Worker · Home on phones (started Nov 10, 2026, 2:30 AM)

**Why:** next in IMPLEMENTATION.md's order, and the worker home is still the pre-redesign page (raw palette classes,
hand-rolled modal). Spec: IMPLEMENTATION.md 3d, story *Screens / Worker · Home (phone)*, `reference/screens/WorkerHome.png`.

**Scope:**
- Backend: `GET /shifts/open` adds `fits`, `why_not`, `adds_hours`, `overtime_hours`, `pickup` (claim or bid) and
  `needs_approval_because` for the worker asking.
- Frontend `/worker/dashboard`: greeting, ClockCard (within 30 min of a shift start or while clocked in; otherwise
  the next shift card), Rest of your week, Up for grabs (only shifts that fit, with hours, overtime and approval note),
  two columns on desktop.

**Status (stopped at the usage limit, ~2:45 AM):** backend done and tested; `frontend/src/lib/workerHome.ts` has the
clock and shift helpers (`homeClock`, `upcomingShifts`, `shiftBounds`, `shiftRange`, `shiftLabel`). Still to do: rewrite
`pages/worker/WorkerDashboard.tsx` on them (ClockCard with geofence like `TimeClock.tsx`, Rest of your week, Up for
grabs with claim for `pickup: 'claim'` and `swapApi.placeBid` for `'bid'`, keep call-out behind a Modal until 3e), then
the IMPLEMENTATION 3d entry.

**After this:** 3e Worker · Change a shift, 3f Manager · Approvals on phones, then Phase 4 restyles.

## Open items

_Nothing open._
