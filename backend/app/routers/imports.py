from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models.user import User
from app.services.import_service import import_products, import_sales, import_suppliers, read_table

router = APIRouter(prefix="/import", tags=["Import"])


def _importer(fonction, file: UploadFile, db: Session) -> dict:
    try:
        return fonction(db, read_table(file.file, file.filename or ""), file.filename or "fichier")
    except ValueError as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Fichier illisible ou valeurs invalides")


@router.post("/products")
def upload_products(file: UploadFile = File(...), db: Session = Depends(get_db),
                    user: User = Depends(require_roles("admin", "manager"))):
    return _importer(import_products, file, db)


@router.post("/suppliers")
def upload_suppliers(file: UploadFile = File(...), db: Session = Depends(get_db),
                     user: User = Depends(require_roles("admin", "manager"))):
    return _importer(import_suppliers, file, db)


@router.post("/sales")
def upload_sales(file: UploadFile = File(...), db: Session = Depends(get_db),
                 user: User = Depends(require_roles("admin", "manager"))):
    return _importer(import_sales, file, db)
