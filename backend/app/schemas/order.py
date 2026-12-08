from typing import Literal

from pydantic import BaseModel, Field


class DecisionRequest(BaseModel):
    decision: Literal["approuve", "modifie", "refuse"]
    quantity: int | None = Field(default=None, gt=0)
    supplier_id: int | None = None
    comment: str | None = None