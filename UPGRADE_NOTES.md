# Shiftkiq: review and upgrade notes

This repo started as a snapshot of the original Shiftkiq code. Everything listed here was
added on top of that snapshot. The original repo was not changed.

## 1. Code review findings (all fixed here)

| # | Severity | Problem | Fix |
|---|----------|---------|-----|
| 1 | **Critical** | `PUT /api/users/me` accepted `role`, so any logged-in user could make themselves a platform **admin**. `POST /api/users/` also let a manager create `admin` or `owner` accounts. | Profile updates now accept only name and phone. Roles can only be assigned within limits (never `admin`). Owner accounts are protected. User management needs the `can_manage_employees` permission. |
| 2 | High | Running the AI Scheduler **deleted every shift in the week**, including published shifts, hand-made shifts, swaps and shifts with time-clock records. | Only untouched shifts created from templates are rebuilt. Protected shifts keep their worker and count toward that worker's hours. Rebuilding a published week needs confirmation. Drafts are reused instead of piling up (168 drafts had accumulated). |
| 3 | High | A worker who marked every day "Unavailable" was treated as **available all the time**. | Days with no availability are stored as explicitly unavailable. The new availability resolver separates "never filled it in" from "can't work". |
| 4 | High | Ontario labour rules were only partly enforced. There was no 8h rest check (the helper existed but never ran), no 48h cap and no day off, and overtime was calculated from each worker's max hours instead of the 44h line. | `services/labour_rules.py` adds hard rules (8h rest, 13h daily span, 48h/week unless there's an agreement, one day off) and warnings (overtime after 44h, meal breaks, 3-hour rule, minimum wage by date: $17.60 until Sep 30 2026, $17.95 from Oct 1 2026). A weekly compliance check was added. |
| 5 | Medium | A manager could assign a worker, role, schedule or template from **another organization** by ID. | `services/org_guard.ensure_in_org` checks this on shift, template and user writes. |
| 6 | Medium | The "Fairness" algorithm never scheduled weekend shifts and couldn't be selected in the app. | Rewritten as "Fair weekends" and registered. |
| 7 | Medium | Notifications with type `shift_open` and others crashed the notifications list, because the column was an Enum that didn't include them. | The column is now a plain string. No migration is needed on SQLite. |
| 8 | Medium | Server `SECRET_KEY` fell back to a public default. | A random key is used instead, with a warning. **Set `SECRET_KEY` in production `.env`.** |
| 9 | Low | Bids and claims didn't check role, overlaps, hours or labour rules. Every worker was notified about every open shift. | See "Smarter swaps" below. |
| 10 | Low | Swap review accepted any status string, and the bids list for a shift wasn't limited to your organization. | Status is validated and the bids list is limited to your organization. |
| 11 | Low | The guided tour showed no steps for owners and called the owner view the "Worker Portal". | Fixed. |

Still worth doing later:

- Move from SQLite and hand-written `.sql` files to Postgres and Alembic migrations.
- Add rate limiting on login.
- Stop exposing `/docs` publicly in production.
- Update the iOS app for the new availability and swap screens. The old iOS endpoints still work.

## 2. New features

### Scheduling engine (`services/scheduling.py`)
- All algorithms share one eligibility check: role, availability, time off, double-booking, max hours and labour rules.
- Plain-language options: **Fair hours** (default), Lowest cost, Seniority first, Fair weekends, Quick fill.
- Each unfilled spot gets an explanation, e.g. "All 3 Grill staff are unavailable: 2 not available then; 1 already working at that time."

### Term-based availability (idea 6)
- Workers set **availability periods** such as "Fall term, Sep 2 – Dec 20" and **dates they can't work**. Neither needs approval.
- Changes only apply after a **lock window** (default 14 days). Editing a current period keeps the locked part as it was.
- Managers are alerted **only** when a change leaves a template slot short-staffed, or conflicts with a shift that person is already on.
- A daily reminder job notifies workers whose availability runs out soon, and nudges anyone who never set it (once a week).
- Team status shows who is up to date, who is running out soon, and who is missing.

### Smarter swaps (idea 5)
- Open swaps notify only teammates who have the role, are free, and wouldn't break a rule.
- Named swaps ask the teammate first (accept or decline).
- Bids and claims are refused with a clear reason.
- **Auto-approve** is an optional org setting. When every rule passes, the swap goes through immediately and managers get an FYI instead of an approval request. It can be set to still ask the manager if the swap would cause overtime or the shift starts soon.

### "Ask to change" assistant (idea 3)
- Managers type requests like "Give Sarah Friday off and keep the grill covered".
- Claude turns the request into structured operations. The server validates every ID and runs the operations through the same rule checks, then shows a preview. Nothing changes until the manager clicks **Apply**.
- Without `ANTHROPIC_API_KEY`, a basic parser handles "give X Friday off", "X can't work Saturday" and "fill the open shifts".

### UI
- **Build schedule** is now the main button. "Delete all" and "Add empty shifts from templates" moved under **More**. The two copy-week buttons were merged into one **Copy last week**.
- A labour-rules badge on the Schedule Builder shows compliance for the week.
- The manager menu is grouped (Schedule / Requests / Team / Settings). A new **Scheduling Rules** page was added.
- Employees paid below minimum wage are flagged.

## 3. Running it

```bash
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env            # set SECRET_KEY (and optionally ANTHROPIC_API_KEY)
.venv/bin/python -m scripts.seed_demo   # optional demo store: owner.demo@example.com / demo1234
cd .. && ./run.sh

# tests
cd backend && .venv/bin/pip install pytest httpx==0.25.2 && .venv/bin/python -m pytest -q
```

### Deploying over the existing database
- New tables (`availability_periods`, `availability_period_slots`, `availability_exceptions`) are created automatically on startup.
- No columns on existing tables changed type in a way SQLite cares about.
- Existing standing templates keep working. Workers can move to term periods at their own pace.
- Add `SECRET_KEY` (and optionally `ANTHROPIC_API_KEY`) to `backend/.env` on the server.
