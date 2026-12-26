from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.models import user, product, supplier, workflow, order, approval, v2  # noqa: F401
from app.routers import auth, imports, products, dashboard, workflows, chat, orders, history, suppliers, v2 as v2_router

Base.metadata.create_all(bind=engine)

app = FastAPI(title="OrkestrIA API")

# Hackathon : on autorise tous les frontends. À restreindre en production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(imports.router)
app.include_router(products.router)
app.include_router(dashboard.router)
app.include_router(workflows.router)
app.include_router(chat.router)
app.include_router(orders.router)
app.include_router(history.router)
app.include_router(suppliers.router)
app.include_router(v2_router.router)


@app.get("/")
def accueil():
    return {"message": "OrkestrIA API fonctionne"}