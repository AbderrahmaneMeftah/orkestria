from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import require_roles
from app.models.user import User
from app.services.import_service import import_products, read_table
from app.services.import_service import import_products, import_suppliers, read_table

router = APIRouter(prefix="/import", tags=["Import"])


@router.post("/products")
def upload_products(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "manager")),
):
    try:
        df = read_table(file.file, file.filename)
        return import_products(db, df)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        raise HTTPException(status_code=400, detail="Fichier illisible ou valeurs invalides")


@router.post("/suppliers")
def upload_suppliers(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "manager")),
):
    try:
        df = read_table(file.file, file.filename)
        return import_suppliers(db, df)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        raise HTTPException(status_code=400, detail="Fichier illisible ou valeurs invalides")