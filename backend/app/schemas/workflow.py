from datetime import datetime
from typing import Any

from pydantic import BaseModel


class WorkflowCreate(BaseModel):
    objective: str


class WorkflowOut(BaseModel):
    id: int
    user_id: int
    objective: str
    status: str
    steps: list[Any]
    recommendation: str | None = None
    anomalies: str | None = None
    thread_id: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}