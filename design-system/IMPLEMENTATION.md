# Implementation plan: bringing the redesign into `frontend/`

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
Story: *Screens / Manager · Schedule builder* and *… · Ask to change*.

- **Toolbar:** week switcher; Build schedule (primary); Copy last week (`shiftsApi.propagateWeek`); More (from templates, Delete all with a `Modal` confirm). This keeps the current behaviour, only restyled.
- **Week grid:** `WeekGrid`, with role rows built from worker types. Map shifts like this:
  - `status: 'open'` → `state="open"`
  - a shift with `call_out_reason` → `state="callout"`, tag "Out", with the covering shift tagged "Cover"
  - unapplied assistant or algorithm changes → `state="proposed"`

  Keep the existing drag-to-assign behaviour, rendered with `ShiftBlock`.
- **Open shifts rail:** reasons come from `AlgorithmResult.shift_preview[].unfilled_reason`. For weeks the algorithm didn't
  build, add `GET /shifts/open/reasons?week_start=` on the server. It runs the eligibility check per open shift and returns
  the reason plus the best suggestion. "Post all to team" calls `shiftsApi.openForPickup` per shift.
- **Under 768px:** replace the grid with a day picker and a list of `ShiftBlock`s for that day.

### 3c. Manager · Review a built week (same route, draft state)
Story: *Screens / Manager · Review a built week*.

- Shown when the week's schedule is a draft, or right after `algorithmApi.run`.
- **Strategy:** a `SegmentedControl` fed by `algorithmApi.listAlgorithms()` (keys and labels from the server). "Rebuild" re-runs.
  Rebuilding a published week opens the existing confirmation, as a `Modal`.
- **Dashed blocks:** diff against the previous week's shifts by role, day, time and person.
- **Hours per person:** from the algorithm result's per-worker hours. Use `max_hours_per_week` / `min_hours_per_week` as the target.
- **Why N are open:** `unfilled_reason`.
- **Holiday badge:** from the holidays API.
- **Sticky footer:** Publish calls `scheduleApi.publish(id)`. Discard deletes the draft. Publish is disabled while
  `ComplianceBadge.issues > 0`, with the reason shown next to it.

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
