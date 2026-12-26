"""Tables added by version 2. Only NEW tables, without foreign keys: a database of
version 1 keeps working (create_all adds these tables and touches nothing else)."""

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class OrderDetail(Base):
    """What the AI proposed for one order, kept as it was before the manager's decision."""
    __tablename__ = "order_details"

    order_id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    workflow_id: Mapped[int] = mapped_column(Integer, index=True)
    sku: Mapped[str] = mapped_column(String(50), index=True)
    proposed_qty: Mapped[int] = mapped_column(Integer)
    base_qty: Mapped[int] = mapped_column(Integer)            # before the learned factor
    proposed_supplier: Mapped[str] = mapped_column(String(150))
    priority: Mapped[str] = mapped_column(String(20))
    rationale: Mapped[str] = mapped_column(Text)
    learned: Mapped[list] = mapped_column(JSON, default=list)
    postponable: Mapped[bool] = mapped_column(Boolean, default=False)


class Reception(Base):
    """Delivery of one approved order, entered by the warehouse worker."""
    __tablename__ = "receptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    sku: Mapped[str] = mapped_column(String(50))
    supplier_name: Mapped[str] = mapped_column(String(150), index=True)
    ordered_qty: Mapped[int] = mapped_column(Integer)
    received_qty: Mapped[int] = mapped_column(Integer)
    promised_days: Mapped[int] = mapped_column(Integer)
    actual_days: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    received_by: Mapped[str] = mapped_column(String(100))
    received_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class BusinessRule(Base):
    """Mémoire métier. kind says how calculs.py uses the value (see services/memory.py)."""
    __tablename__ = "business_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(30))
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text, default="")
    value: Mapped[float | None] = mapped_column(Float, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class LearnedRule(Base):
    """The manager's answer to a suggestion of the app. No row = not answered yet."""
    __tablename__ = "learned_rules"

    key: Mapped[str] = mapped_column(String(250), primary_key=True)
    active: Mapped[bool] = mapped_column(Boolean)
    decided_by: Mapped[str] = mapped_column(String(100))
    decided_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class WeeklySale(Base):
    __tablename__ = "weekly_sales"

    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(50), index=True)
    week: Mapped[str] = mapped_column(String(10))   # 2026-S50, sorts by date
    quantity: Mapped[float] = mapped_column(Float)


class DataIssue(Base):
    """A problem found in an imported file (missing value, duplicate, ...)."""
    __tablename__ = "data_issues"

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(200))
    sku: Mapped[str | None] = mapped_column(String(50), nullable=True)
    kind: Mapped[str] = mapped_column(String(30))   # manquant / doublon / invalide
    field: Mapped[str | None] = mapped_column(String(50), nullable=True)
    message: Mapped[str] = mapped_column(Text)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
