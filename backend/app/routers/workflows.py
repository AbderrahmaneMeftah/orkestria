from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.workflow import Workflow
from app.schemas.workflow import WorkflowCreate, WorkflowOut

router = APIRouter(prefix="/workflows", tags=["Workflows"])


@router.post("", response_model=WorkflowOut, status_code=201)
def create_workflow(
    data: WorkflowCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    workflow = Workflow(user_id=user.id, objective=data.objective, status="en_cours", steps=[])
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


@router.get("", response_model=list[WorkflowOut])
def list_workflows(
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = select(Workflow).order_by(Workflow.created_at.desc())
    if user.role == "employee":
        query = query.where(Workflow.user_id == user.id)
    if status:
        query = query.where(Workflow.status == status)
    return db.scalars(query).all()


@router.get("/{workflow_id}", response_model=WorkflowOut)
def get_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    workflow = db.get(Workflow, workflow_id)
    if not workflow or (user.role == "employee" and workflow.user_id != user.id):
        raise HTTPException(status_code=404, detail="Workflow introuvable")
    return workflow