# Working with the Shiftkiq design system (for Claude Code)

This folder is the source of truth for how Shiftkiq looks and behaves. When you build or change UI in
`frontend/`, match the stories here exactly.

## Rules
- Colours, type, radii, shadows and control heights come ONLY from the tokens: use the semantic Tailwind
  utilities from `tailwind.preset.js` (`bg-surface`, `text-ink`, `text-ink-muted`, `border-border-strong`,
  `bg-primary`, `bg-warning-soft`, `text-page-title`, `h-control-md`…). Never `slate-*`, `indigo-*`, `brand-*`,
  hex values or arbitrary colours in product code. If something is missing, add a token here first.
- Every screen must work in light and dark (`data-theme="dark"` on `<html>`), at 390px and at 1440px.
- One `primary` button per screen. Destructive actions use `danger` and sit behind a Modal.
- Status always shows a word (+ icon/dot), never colour alone: use `StatusBadge` / `toneForStatus`.
- Anything the scheduler or assistant proposes is shown as a `CalendarWorker` with `state: 'proposed'` and needs an explicit
  Apply / Publish. After applying, show a `Toast` with Undo.
- The schedule is `ScheduleCalendar`: hours down the side, days across, one outline per shift template holding its
  people. Never reintroduce rows by role or time-of-day buckets.
- Shift templates on the same day never overlap (enforce on the server and in the Shift templates form with
  `validateDayTemplates`).
- Every open shift shows its reason (`unfilled_reason` from the algorithm, or the eligibility check).
- Copy: sentence case, Canadian spelling (labour), no emoji, buttons say the outcome ("Rebuild week", never "OK").
- Icons: `lucide-react`, 16px in buttons/badges, 18px in nav, 20px in the top bar.
- Accessibility: real `<button>`/`<a>`/`<label>`; icon-only buttons need `aria-label`; counts go in the label.
  Keep the a11y panel clean in Storybook.

## When you change a component here
Update its story, run `npm run typecheck` and `npm run build-storybook`, and check both themes.
