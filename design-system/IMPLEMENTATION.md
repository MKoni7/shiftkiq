# Implementation plan: bringing the redesign into `frontend/`

> **Status (Nov 10, 2026):** Phases 1 and 2 are done; in Phase 3, 3a, 3b, 3c and 3g are built. Next: 3d, 3e, 3f.
>
> **Status (Oct 15, 2026):** Phase 1 is done. The components were copied into `frontend/src/ui/`. Since then the
> schedule view changed to the approved **hour-by-hour calendar with shift-template outlines** (`ScheduleCalendar`), and
> templates may no longer overlap. Before continuing:
> - Re-sync `frontend/src/ui/` from `design-system/src/`. Copy `components/ScheduleCalendar.tsx`, `lib/templates.ts`,
>   `components/AppShell.tsx` and `index.ts`.
> - Delete `WeekGrid` and `ShiftBlock` (and their stories) from both places.
> - Remove the "Legacy" block from `design-system/src/data/demo.ts`.

This is the brief for Claude Code. The Storybook in this folder is the spec. Build the app screens to
match its **Screens** stories, using its components, in both themes.

Work in the phases below. Each phase should leave the app working and is a good PR boundary.

---

## Phase 1: Foundations (no visual change to layouts yet)

1. **Make the components importable from the app.** Pick one approach:
   - **Copy (simplest):** copy `design-system/src/{components,lib,styles,fonts}` to
     `frontend/src/ui/`. Keep `design-system/` as the Storybook and update both together.
   - **Alias:** in `frontend/vite.config.ts` and `frontend/tsconfig.json`, alias `@shiftkiq/ui` to
     `../design-system/src/index.ts`. Add `../design-system/src/**/*.{ts,tsx}` to Tailwind `content`.
2. **Tokens.** Import `tokens.css` first in `frontend/src/index.css`, before the `@tailwind` lines, and
   bring the fonts with it.
3. **Tailwind.** In `frontend/tailwind.config.js`, add `presets: [preset]` from `design-system/tailwind.preset.js`.
   Then remove the old `brand` colour block and the Inter `fontFamily`, since the preset defines both.
   Add `clsx` to `frontend/package.json`.
4. **Font.** Remove the Google Fonts Inter `<link>` from `frontend/index.html`. Geist is loaded by `tokens.css`.
5. **Base styles.** Replace the `@layer base` rules in `frontend/src/index.css` with the ones in
   `design-system/src/styles/index.css`:
   - `bg-canvas text-ink`
   - border colour from `--border`
   - the focus ring
   - reduced motion
6. **Dark mode.**
   - Set `data-theme` on `<html>` from a user setting stored in the profile or `localStorage`. The default is "light"
     (decided 2026-10-01: light regardless of the OS setting until every page is on tokens; the iOS app is locked to light).
   - Follow `prefers-color-scheme` when the setting is "system".
   - Add a toggle on the Profile page.
7. **Legacy component classes.** Keep the old `@layer components` classes (`.btn-primary`, `.card`,
   `.input`, `.badge`…) for now, but re-point them at semantic tokens so old pages don't break in dark mode:
   - `bg-white` → `bg-surface`
   - `text-slate-900` → `text-ink`
   - `border-slate-200` → `border-border`
   - `bg-brand-600` → `bg-primary`

   Delete them in Phase 4.

**Done when:** the app builds, every page still renders, and the font is Geist.

## Phase 2: Shell and shared components

| Replace in `frontend/` | With (design-system) | Notes |
|---|---|---|
| `components/common/Badge.tsx` + `statusColor()` in `lib/utils.ts` | `StatusBadge`, `toneForStatus`, `statusLabel` | Labels become sentence case without underscores ("Pending approval"). |
| `components/common/StatCard.tsx` | `StatCard` | `color` prop → `tone`. |
| `components/common/Modal.tsx` | `Modal` | Same props, plus `footer`. Use it for every confirm. |
| `components/common/LoadingSpinner.tsx` | `Button loading`, plus keep `PageLoader` restyled with `text-primary` | |
| `components/common/AnnouncementBanner.tsx` | `Callout` (info / warning / danger) | `critical` maps to `danger`, with no dismiss. |
| `components/schedule/ComplianceBadge.tsx` | `ComplianceBadge` (visual) | Keep the query and the report modal, rendered with `Modal`. |
| `components/schedule/AssistantPanel.tsx` | `AssistantPanel` (visual) | Keep the mutations. Pass `preview`, `previewing`, `applying`, `examples`, `aiEnabled`. Toast with Undo after apply. |
| `components/layout/*Sidebar.tsx` | `Sidebar` with `linkComponent` | Wrap react-router `NavLink`. Light sidebar. Keep the manager groups Schedule / Requests / Team / Settings and all existing routes. |
| `components/layout/TopBar.tsx` | `TopBar` | Real page title. Keep the notifications panel and polling. |
| `components/layout/*Layout.tsx` | `AppShell` (desktop) and `TabBar` (phones, under `lg`) | On phones, show the TabBar instead of the drawer for workers. Managers keep the drawer plus the TabBar. |
| react-hot-toast default toasts | `toast.custom(() => <Toast … />)` | |

**Done when:** every page uses the new shell, works in both themes, and still passes the existing tests.

## Phase 3: Key screens (match the Screens stories)

### 3a. Manager · Today: `/manager/dashboard` (`pages/manager/ManagerDashboard.tsx`)
Story: *Screens / Manager · Today*.

| Section | Data source (existing) | Gap |
|---|---|---|
| Stat cards | `shiftsApi.list({week_start, week_end})`, `rulesApi.compliance(week)`, `timeClockApi.teamSummary(week)` | Hours budget: there is no budget field yet. Add `weekly_hours_budget` to org settings, or hide that card until it exists. |
| Needs your decision | `timeOffApi.listAll('pending')`, `swapApi.allSwaps()` filtered to `pending_approval`, `shiftsApi.listOpen()` | **The suggested fix per item is new.** Add `GET /manager/decisions?week_start=`. It returns items `{kind, title, body, suggestion: {label, action, payload}, alternatives[]}`, built with the same eligibility check the scheduler uses (`services/scheduling.py`), so "Dev Rao can cover it with no overtime" is computed, not invented. |
| On the floor today | `timeClockApi.teamActive()` plus today's shifts | |
| Ask Shiftkiq | `assistantApi.status/preview/apply` | Already exists. |
| Handled for you | `auditApi.list({limit: 5})` | Audit entries need a human sentence. Add `summary` to `AuditLog` on the server, or map `action` + `entity_type` to text in one place on the client. |

### 3b. Manager · Schedule builder: `/manager/schedule` (`pages/manager/ScheduleBuilder.tsx`)
Story: *Screens / Manager · Schedule builder* and *… · Ask to change*. Component: *Components / ScheduleCalendar*.

**Approved layout (owner sign-off, Oct 2026):** hours of the day down the side (6 AM to midnight), Monday–Sunday
across. Each shift template the owner created in Shift templates is an **outline** spanning its hours on that day.
Inside each outline are the people working it, with their worker type and colour dot. Hovering or keyboard-focusing an
outline shows the template's name. A **Show shift names** switch puts the names on every outline for touch screens.
There are **no rows by role** and **no Morning/Midday/Evening buckets**.

- **Toolbar:**
  - week switcher
  - Show shift names switch
  - More: "Add empty shifts from templates" and "Delete all", with a `Modal` confirm
  - Copy last week (`shiftsApi.propagateWeek`)
  - Build next week (primary)
- **Calendar:** `<ScheduleCalendar days=… now=… showNames=… onBlockClick onWorkerClick />`. Build `days` like this:
  1. For each day, take that day's templates from `shiftsApi.listTemplates()` (`day_of_week`, `start_time`, `end_time`,
     `name`), using `parseTime()` from `lib/templates.ts`.
  2. Put each shift in the block of its `template_id`. A shift with no template (made by hand) goes into the block whose
     hours contain its start time.
  3. One `CalendarWorker` per filled or required spot:
     - `status: 'open'` → `state: 'open'`
     - `call_out_reason` → `state: 'callout'`, and the shift that replaced it → `state: 'cover'`
     - an unapplied assistant or algorithm change → `state: 'proposed'`
     - `role`/`roleColor` come from `worker_type_name`/`worker_type_color`

  Clicking a worker opens the assign list (reuse PeopleRoster's AssignList and `POST /shifts/{id}/add-person`).
  Keep drag-to-assign onto a worker chip.
- **Open spots card:** reasons come from `AlgorithmResult.shift_preview[].unfilled_reason`. For weeks the algorithm
  didn't build, add `GET /shifts/open/reasons?week_start=` on the server. It runs the eligibility check per open shift
  and returns the reason plus the best suggestion. "Post all to team" calls `shiftsApi.openForPickup` for each.
- **Under 768px:** show a day picker and that day's outlines stacked (the same `TemplateBlock`s at full width, no hour axis).

#### New rule: shift templates never overlap
The owner splits each day into templates that run **back to back**. If Opening ends at 2 PM, the next template starts at
2 PM or later. This is what lets every outline use the full width of its day.

- **Server:** in the shift-template create and update routes, reject a template whose time range overlaps another
  template on the same `day_of_week` for that organization. Return 422 with the message from the same logic as
  `validateDayTemplates()` in `lib/templates.ts`, e.g. "Mid starts at 9 AM, before Opening ends at 2 PM. Start it at
  2 PM or later." Add backend tests.
- **Shift templates page:** validate as the owner types, using `validateDayTemplates()`. When adding a template, prefill
  its start with the end of the day's last template. Show the day's templates as a mini timeline so gaps and order are
  obvious.
- **Existing data:** write a one-off check that lists overlapping templates per organization. Don't auto-change them:
  show owners a banner on Shift templates ("2 templates overlap on Monday — fix them so your schedule reads clearly")
  until they're fixed. Until then the calendar still renders, and the component logs a warning in development.
- Hours budget, overtime and the scheduler are unaffected: they already work per shift.

### 3c. Manager · Review a built week: `/manager/schedule?week=…` while the week is a draft
Story: *Screens / Manager · Review a built week*. Built in `components/schedule/ReviewWeek.tsx` (Nov 2026), with
`lib/review.ts` for the diff and hours.

- **When:** the week's schedule is a draft (right after Build next week or Rebuild, or any later visit). A published
  schedule for the same week wins over stray drafts. `?mode=edit` opens the draft in the normal builder instead
  (assistant, By person, More); the builder then shows "This week is a draft" with **Review and publish**.
- **Top bar:** back arrow (leaves the review and keeps the draft), title, Draft badge, labour rules badge. Pages set the
  arrow and the sticky footer through `usePageHeader({ leading, footer })`; on phones the footer sits above the TabBar
  (`AppShell footerClassName`).
- **Banner:** "Shiftkiq built this week with {strategy}" and "33 of 63 spots filled · 30 open · 129 of 180 budgeted h ·
  20 changes from last week, shown dashed". A `SegmentedControl` of `algorithmApi.listAlgorithms()`; the button reads
  "Rebuild" or "Rebuild with {strategy}" and re-runs `algorithmApi.run` with the draft's `schedule_id`.
- **Calendar:** the same `ScheduleCalendar` (`WeekCalendar`: day picker under 768px) and Show shift names switch.
  - People who differ from last week are `state: 'proposed'` ("New"). The diff key is day, template outline and person
    (`lastWeekKeys()` reads last week's calendar, so hand-made shifts land in the same outline). If nobody was scheduled
    last week, nothing is dashed and the banner says there's nothing to compare with.
  - Holiday badge on the day header, and a note under the legend per holiday: "Mon, Nov 23 is X: 4 people working it."
  - Clicking a person or open spot opens the same spot panel as the builder.
- **Hours per person:** `HoursList` of scheduled hours against `max_hours_per_week`, with one sentence: within N h of
  the target (or who has the most room), who is past their maximum or under `min_hours_per_week`, and whether anyone
  goes past 44 h.
- **Why N are open:** `GET /shifts/open/reasons`. N counts spots, not shift rows: the endpoint groups shifts like the
  calendar (day, template, role, hours) and returns `open_count` per slot, so a slot asking for 3 Grill with 1 filled
  gets one row "2 open". `can_post` is false when the row points at the filled shift (an offer adds a position there).
  "Post open spots when published" is a toggle; Publish then posts each postable row to the people who can take it.
- **Sticky footer:** "Nothing is sent until you publish. N people will get their schedule." **Discard draft** (Modal,
  `DELETE /schedules/{id}?discard_shifts=true`: the build's shifts go, hand-made and swapped/bid/clocked ones stay),
  **Save for later**, **Publish to workers** (`scheduleApi.publish`). Publish is disabled while the compliance report
  has violations, and the sentence becomes the reason. On phones the buttons read Discard / Save for later / Publish
  and the sentence shows only when publishing is blocked.

### 3d. Worker · Home on phones: `/worker/dashboard` (`pages/worker/WorkerDashboard.tsx`)
Story: *Screens / Worker · Home (phone)*.

- **ClockCard:**
  - Data comes from `timeClockApi.active()` and the next shift from `shiftsApi.list`.
  - The button calls `clockIn(shift_id)` or `clockOut()`.
  - Show it at the top within 30 minutes of a shift start, or while clocked in. Otherwise show the next shift card.
- **Rest of your week:** the worker's remaining shifts this week. Tapping one opens 3e.
- **Up for grabs:** shifts the worker is eligible for. This needs the overtime and approval note on each item.
  Extend `GET /shifts/open` so each shift carries `fits: boolean`, `adds_hours`, `overtime_hours` and `needs_approval_because`.
  `placeBid` already returns `needs_approval_because`.
- **Desktop:** the same content in the AppShell, in two columns.

### 3e. Worker · Change a shift: `/worker/swaps` (shift detail)
Story: *Screens / Worker · Change a shift (phone)*.

- **Modes:** Swap / Give away / Call out map to `swapApi.requestSwap` (with or without `target_worker_id`) and `shiftsApi.callOut`.
- **Who can take it:** today `swapApi.whoCanCover(shift_id)` returns only `{id, name}`. Extend it to return
  `hours_after` and `cross_trained`, plus an `ineligible: [{name, reason}]` list from the same rule check.
- **Approval callout:** reads the org's `swap_rules.auto_approve` setting. When auto-approve is off, or overtime would need
  approval, switch it to an info callout: "Maya approves it first, because …".

### 3f. Manager · Approvals on phones
Story: *Screens / Manager · Approvals (phone)*.

- Same data as 3a "Needs your decision", using `DecisionItem variant="card"`.
- On phones, `/manager/dashboard` shows this list first. Add the TabBar with an Approvals count.

### 3g. Manager · Schedule by person: `/manager/schedule?view=person` (`pages/manager/ScheduleBuilder.tsx`)
Story: *Components / PersonSchedule* and *Screens / Manager · Schedule by person*. Built on `PersonSchedule` and `buildPersonWeek()` (`lib/calendar.ts`).

- **View switch:** By hour / By person in a `SegmentedControl`. The choice is in the URL (`?view=person`) and remembered per user in localStorage.
- **Rows:** one per active, schedulable person. Chips show that day's role and shift template. Blank days show
  Unavailable or Time off (approved requests only). Called-out, covering, suggested and asked-off chips are tagged.
- **Open spots row:** collapsible, with a one-line summary when collapsed. The state is remembered per user.
- **Hours:** each person's hours sit against `max_hours_per_week`, amber within 2 h of the overtime line and red above it.
  A "Per day" footer row shows people and hours per day, plus the week total (of the budget).
- **Sort menu** ("Sort: …", radio items, each with a one-line description), saved per user (`shiftkiq:person-sort:<user>`):
  Privilege level (default), First name, Last name, Most hours this week, Fewest hours this week, Seniority (hire date).
  Name breaks ties in every option.
- **Privilege ranking:** with Privilege level sort, managers without a custom role come first, then custom roles by `rank`,
  then Staff. Dividers ("SUPERVISOR · 1 person") show only for this sort. People are never grouped by worker role.
- **Setting the rank:** on `/manager/roles` (Privilege Levels), owners drag a level by its handle or use the arrows. The page calls
  `rolesApi.reorder` with the full ordered id list. `rank` is stored on the custom role (`add_custom_role_rank.sql`).
- **Interactions:**
  - Click a *Suggested* chip to offer the shift to that person. Other chips and open spots open the same spot panel as By hour.
  - Click a blank day (the + shows on hover or focus) to open `AddPersonShiftDialog` ("Add shift for {name} on {day}").
    Rules are checked before it's saved.
  - The header stays pinned while the page scrolls. Narrow screens scroll the table inside one container.
- The Screens story shows name order only. Sorting and ranking live in the app (`buildPersonWeek`), not in `PersonSchedule`;
  the PersonSchedule story *ByPrivilegeLevel* shows the grouped result.

## Phase 4: Everything else
Restyle the remaining pages with the components and tokens, one page per commit, then delete the legacy
`@layer components` classes. Order:
1. Employees
2. Team Availability
3. Shift Templates
4. Time Off
5. Shift Swaps
6. Timesheet
7. Messages
8. News
9. Reports
10. Rules
11. Roles
12. Holidays
13. Profile
14. Auth
15. Public pages
16. Admin

---

## Acceptance checklist (every PR)
- [ ] Matches the corresponding story in both themes at 390px, 1024px and 1440px.
- [ ] No raw palette utilities (`slate-`, `indigo-`, `brand-`, `gray-`, hex) in product code. Check with
      `grep -rnE "(slate|indigo|brand|gray|amber|red|green|blue)-[0-9]" frontend/src`.
- [ ] One primary button per screen. Destructive actions confirm in a `Modal`.
- [ ] Every open shift shows a reason. Every proposed change needs Apply or Publish and offers Undo.
- [ ] Keyboard: everything reachable, the focus ring is visible, Esc closes modals.
- [ ] Contrast: text 4.5:1 and controls 3:1 (the tokens already meet this, so don't override them).
- [ ] `npm run build` in `frontend/` passes. Backend tests pass for any new endpoint.

## Open questions for the product owner
- Hours budget: per week or per location, and who sets it?
- Should auto-approve of swaps be on by default for new organizations?
- ~~Dark mode default~~: decided 2026-10-01, light by default on web (dark/system opt-in from Profile) and light-only on iOS.
