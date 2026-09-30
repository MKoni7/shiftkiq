from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class TemplateRoleRequirement(DBModel):
    """Minimum count of a specific privilege level (CustomRole) required on a shift template."""

    __tablename__ = "template_role_requirements"

    template_id = Column(String(36), ForeignKey("shift_templates.id", ondelete="CASCADE"), nullable=False)
    custom_role_id = Column(String(36), ForeignKey("custom_roles.id", ondelete="CASCADE"), nullable=False)
    required_count = Column(Integer, nullable=False, default=1)

    # Relationships
    template = relationship("ShiftTemplate", back_populates="role_requirements")
    custom_role_rel = relationship("CustomRole", lazy="joined")
