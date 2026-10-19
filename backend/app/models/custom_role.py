from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Text

from app.models._base import DBModel


class CustomRole(DBModel):
    """Org-defined privilege level (e.g. Supervisor, Lead, Assistant Manager).

    A user with a custom_role_id inherits these permissions *in addition to*
    their base role. This lets owners create fine-grained hierarchies without
    changing the core owner/manager/worker system.
    """

    __tablename__ = "custom_roles"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    color = Column(String(20), default="#6366f1", nullable=False)
    # Order of the privilege levels, 1 = highest. Owners drag to reorder; new roles go last.
    rank = Column(Integer, default=0, nullable=False)

    # ── Permission flags ───────────────────────────────────────────────────────
    # Schedule management — create/edit/delete shifts, publish/run algorithm
    can_manage_schedule = Column(Boolean, default=False, nullable=False)
    # Employee management — add/edit/deactivate team members
    can_manage_employees = Column(Boolean, default=False, nullable=False)
    # Request approval — time off, shift swaps
    can_approve_requests = Column(Boolean, default=False, nullable=False)
    # Reports & activity log
    can_view_reports = Column(Boolean, default=False, nullable=False)
    # Settings — worker types, templates, holidays, news feed
    can_manage_settings = Column(Boolean, default=False, nullable=False)
    # Billing / subscription
    can_manage_billing = Column(Boolean, default=False, nullable=False)
