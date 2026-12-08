"""Small FastAPI around the graph, for the backend/frontend team.

Run (from ai/, venv active):
    uvicorn orkestria.api:app --reload --port 8001
Docs: http://localhost:8001/docs
"""

import uuid
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langgraph.types import Command
from pydantic import BaseModel, Field

from . import config
from .graph import graph

app = FastAPI(title="OrkestrIA AI API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class DemandeIn(BaseModel):
    demande: str = Field(min_length=3, examples=["Prépare le plan d'achat de la semaine prochaine"])


class DecisionIn(BaseModel):
    produit_id: str
    decision: Literal["accepte", "modifie", "rejete"]
    qte: Optional[int] = Field(default=None, ge=0, description="Only for 'modifie'")
    fournisseur: Optional[str] = Field(default=None, description="Only for 'modifie'")
    commentaire: Optional[str] = None


class DecisionsIn(BaseModel):
    decisions: list[DecisionIn]


def _config(thread_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id}}


def _vue(thread_id: str) -> dict:
    snap = graph.get_state(_config(thread_id))
    if not snap.values:
        raise HTTPException(404, "Plan introuvable (thread_id inconnu ou serveur redémarré).")
    valeurs = {k: v for k, v in snap.values.items() if k not in ("produits", "fournisseurs")}
    statut = "en_attente_validation" if "validation_humaine" in snap.next else "termine"
    return {"thread_id": thread_id, "statut": statut, **valeurs}


@app.get("/health")
def health() -> dict:
    return {"ok": True, "gemini": not config.offline(), "model": config.GEMINI_MODEL}


@app.post("/plans")
def creer_plan(body: DemandeIn) -> dict:
    """Run the graph until the human validation pause. Returns propositions + explanation."""
    thread_id = str(uuid.uuid4())
    graph.invoke({"demande": body.demande}, _config(thread_id))
    return _vue(thread_id)


@app.get("/plans/{thread_id}")
def lire_plan(thread_id: str) -> dict:
    return _vue(thread_id)


@app.post("/plans/{thread_id}/decisions")
def valider_plan(thread_id: str, body: DecisionsIn) -> dict:
    """Resume the graph with the manager's decisions. Returns orders, journal and stats."""
    vue = _vue(thread_id)
    if vue["statut"] != "en_attente_validation":
        raise HTTPException(409, "Ce plan n'attend pas de validation.")

    propositions = {p["produit_id"]: p for p in vue["propositions"]}
    for d in body.decisions:
        p = propositions.get(d.produit_id)
        if p is None:
            raise HTTPException(422, f"produit_id inconnu dans ce plan: {d.produit_id}")
        if d.fournisseur and d.fournisseur not in {o["fournisseur"] for o in p["alternatives"]}:
            raise HTTPException(422, f"{d.produit_id}: fournisseur non proposé: {d.fournisseur}")

    graph.invoke(Command(resume=[d.model_dump() for d in body.decisions]), _config(thread_id))
    return _vue(thread_id)
