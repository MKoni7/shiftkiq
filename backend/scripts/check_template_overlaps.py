"""
One-off check: list shift templates that break the "never overlap" rule, per organization.

    cd backend && python -m scripts.check_template_overlaps

Read-only. Templates saved before the rule existed are not changed; owners see a banner on the
Shift templates page until they fix them. Exits with status 1 if any problems are found.
"""

import sys
from collections import defaultdict

from app.core.database import SessionLocal
import app.models  # noqa: F401
from app.models import Organization, ShiftTemplate
from app.services.template_rules import from_model, validate_day_templates

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def main() -> int:
    db = SessionLocal()
    try:
        by_org_day = defaultdict(list)
        for t in db.query(ShiftTemplate).all():
            by_org_day[(t.organization_id, t.day_of_week)].append(t)
        orgs = {o.id: o.name for o in db.query(Organization).all()}

        found = 0
        report = defaultdict(list)
        for (org_id, day), templates in sorted(by_org_day.items(), key=lambda kv: (orgs.get(kv[0][0], ""), kv[0][1])):
            for p in validate_day_templates(from_model(t) for t in templates):
                report[org_id].append(f"  {DAYS[day]}: {p.message}")
                found += 1

        if not found:
            print("No overlapping shift templates.")
            return 0
        for org_id, lines in report.items():
            print(f"{orgs.get(org_id, org_id)} ({org_id}): {len(lines)} problem(s)")
            print("\n".join(lines))
        print(f"\n{found} problem(s) in {len(report)} organization(s). Nothing was changed.")
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
