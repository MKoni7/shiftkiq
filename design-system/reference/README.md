# Design reference: approved screens (Oct 18, 2026)

Moh approved these designs on the claude.ai design canvas "Shiftkiq key screens". Claude Code can't open that canvas,
so this folder brings it into the repo:

- `screens/*.png`: pictures of every screen. **This is what the result must look like.**
- `canvas/*.dc.html`: the canvas source for each screen, with exact CSS values, copy and demo data. Read it for details.
  It won't run in a browser on its own: it needs the canvas runtime, and its `{{…}}` holes are filled by the script at
  the bottom of each file.

| Screen | Picture | Source | Status |
|---|---|---|---|
| Manager · Today | `screens/Main.png` | `canvas/Main.dc.html` | In the plan (3a) |
| Schedule · By hour | `screens/Schedule.png` | `canvas/Schedule.dc.html` | In the plan (3b). **New:** By hour / By person switch above the calendar |
| Schedule · By person | `screens/ScheduleByPerson.png`, `-dark.png`, `-sort-menu-open.png` | `canvas/ScheduleByPerson.dc.html` | **New (spec below)** |
| Review a built week | `screens/Review.png` | `canvas/Review.dc.html` | In the plan (3c) |
| Worker · Home | `screens/WorkerHome.png` | `canvas/WorkerHome.dc.html` | In the plan (3d) |
| Worker · Change a shift | `screens/WorkerSwap.png` | `canvas/WorkerSwap.dc.html` | In the plan (3e) |
| Manager · Approvals (phone) | `screens/ManagerApprovals.png` | `canvas/ManagerApprovals.dc.html` | In the plan (3f) |

Where a picture and the Storybook differ, the picture wins. Update the Storybook to match.

---

## 1. Schedule toolbar (both views)

- **Row 1:**
  - Left: ‹ This week › and the date range, plus "44 of 49 spots filled · 274 of 300 h" in `text-small text-ink-subtle`.
  - Right: More (ghost), Copy last week (secondary), Build next week (primary).
  - Nothing may wrap onto a second line at 1280px or wider.
- **Row 2**, just above the table:
  - Left: a **By hour / By person** segmented switch, with clock and users icons. It's a real route or query param
    (`/manager/schedule?view=person`), and the last choice is remembered per manager.
  - Right: "Show shift names" (By hour only), or "13 people" + the **Sort** menu (By person only).

## 2. Schedule · By person (new component `PersonSchedule`, new story *Screens / Manager · Schedule by person*)

### Layout
- **Grid columns:** `200px` (person) + 7 × `minmax(0,1fr)` (Mon–Sun) + `100px` (This week · Hours).
  - min-width 1080px
  - 12px outer radius, hairline borders
- **Header row:** Person · Mon 5 … Sun 11 (today in `primary-soft`) · "This week / Hours". It stays pinned
  (`position: sticky; top: 0`) while scrolling.
  - The table also scrolls sideways on narrow screens. Put both scroll directions on **one** container, or use
    `overflow-x: clip` on the wrapper; otherwise sticky breaks.

### Rows
- **Person column:**
  - avatar initials
  - full name (ellipsis)
  - a second line with the **privilege badge**, shown only for levels above Staff (e.g. "Supervisor", "Shift lead", in
    `primary-soft`), followed by **every role the person is trained for**, e.g. "Grill · Cashier" (ellipsis, full text in
    `title`)
  - **People are NOT grouped by role.** One person can work different roles on different days.
- **Day cells** hold zero or more **shift chips**. Each chip has 3 lines, each ellipsised, never wrapping or overflowing:
  1. dot (worker-type colour) + **that day's worker type**, e.g. "Grill"
  2. shift template name, e.g. "Afternoon"
  3. hours, e.g. "3 – 8 PM"

  The chip background is the worker-type colour at 11% (20% in dark). Optional tag line:
  - **Called out:** red, role struck through
  - **Covering:** neutral
  - **Suggested:** dashed `primary`; Shiftkiq's proposal; clicking it offers the shift
  - **Asked off:** `info`; pending time-off request on that shift
  - **Open:** dashed amber, open-spots row only

  Hover `title` gives the full sentence, e.g. "Grill · Close · 8 PM – 12 AM · suggested by Shiftkiq, click to offer".
- **Empty states in a cell:**
  - "Unavailable": striped neutral pill, from availability
  - "Time off": `info-soft` pill, from approved time off
  - blank: off
  - Clicking a blank cell opens "Add shift for {name} on {day}", with the rule check before saving.
- **Hours column:** "29 h / 32" (scheduled / `max_hours_per_week`) with a 64px meter. Amber plus "1 h to overtime"
  when within 2 h of 44.
- **Footer row "Per day":** "7 people / 44 h" per day, and the week total "274 h / of 300 h".
- **Cells:** `min-width: 0; overflow: hidden`. **No text may ever spill into the next day's cell**, at any width or in
  either theme.

### Open spots bar (collapsible)
- A full-width amber bar directly under the header: "▸ Open spots · 5 · 24 h unfilled · Fri 1 · Sat 2 · Sun 2" … Hide/Show.
- Clicking it expands or collapses a row of open-spot chips per day. The bar itself always stays visible.
- Remember open/closed per manager (localStorage is fine).

### Sort menu (default: Privilege level)
A "Sort: {option} ▾" button opens a menu of radio items, each with a one-line description:

| Option | Order |
|---|---|
| **Privilege level** (default) | rank ascending (Manager → Supervisor → Shift lead → Key holder → Staff), then name. Shows small divider rows "SUPERVISOR · 1 person", "SHIFT LEADS · 2 people" … |
| First name (A–Z) | first name |
| Last name (A–Z) | last name |
| Most hours this week | hours descending, then name |
| Fewest hours this week | hours ascending, then name |
| Seniority | `seniority_date` ascending (longest-serving first) |

Remember the choice per manager.

### Data needed
- **Privilege rank:** `CustomRole` (Privilege Levels page) has no order today.
  - Add an integer `rank` to `custom_roles`, with a migration that defaults to creation order.
  - Let owners drag to reorder on the Privilege Levels page.
  - Return `custom_role.rank` and `custom_role.name` on users.
  - Owners and managers without a custom role sort first; people with no privilege level count as "Staff".
- **Roles per person:** `worker_type_ids` / `worker_type_names` already exist on `User`. Each chip's role comes from the
  shift's `worker_type_id`, not from the person.
- **Seniority:** `User.seniority_date` (exists).
- **Unavailable / Time off:** the availability resolver and approved time-off requests for the week.
- **Suggested chips:** the best candidate from the open-shift reasons endpoint in plan 3b, shown on that person's row.
