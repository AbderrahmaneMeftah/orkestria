from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.mock_orchestrator import order_to_dict, run_mock_orchestrator

router = APIRouter(prefix="/chat", tags=["Chat"])


@router.post("", response_model=ChatResponse)
def chat(
    data: ChatRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    workflow, orders = run_mock_orchestrator(db, user, data.message)
    return {
        "workflow": workflow,
        "orders": [order_to_dict(db, o) for o in orders],
    }