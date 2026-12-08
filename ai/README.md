# ai/

**Owner:** Member 3 — Abderrahmane

**Stack:** Gemini + LangGraph + Pandas + FastAPI

AI orchestrator of OrkestrIA: the manager writes a goal in natural language
(French, Darija or Arabic), the graph prepares a purchase plan, and **nothing is
ordered before the manager accepts / modifies / rejects each line**.

## Setup

```bash
python -m venv venv
venv\Scripts\activate        # Windows
pip install -r requirements.txt
```

Put your `GEMINI_API_KEY` in `ai/.env` (never commit it). Optional:
`GEMINI_MODEL=gemini-3.5-flash-lite`, `ORKESTRIA_OFFLINE=1` (no Gemini, rule-based
fallback), `ORKESTRIA_DATA_DIR=...` (another data folder).

## The graph (`orkestria/graph.py`)

```
START -> comprendre_demande (Gemini) -> charger_donnees (Pandas) -> analyser_besoins
      -> controler_budget -> expliquer (Gemini) -> validation_humaine [PAUSE]
      -> enregistrer (journal + stats + purchase orders) -> END
```

Gemini only **understands** the request and **writes** the explanation.
All numbers are plain Python in `orkestria/calculs.py`:

| Value | Formula |
| --- | --- |
| ventes_jour | ventes_30j / 30 |
| couverture_jours | (stock_actuel + commandes_en_cours) / ventes_jour |
| qte | ceil(ventes_jour × horizon + stock_securite − stock_actuel − commandes_en_cours), min 0 |
| rupture | couverture_jours < delai_jours of the supplier |
| supplier | cheapest among those delivering before the stockout; else the fastest |
| budget | sum of totals; if > budget_max, postpone the least urgent products first |

If Gemini is down, the graph keeps working (rule-based intent + template explanation).

## Data (`data/`)

`produits.csv|xlsx`: produit_id, produit, categorie, unite, stock_actuel,
commandes_en_cours, ventes_30j, stock_securite
`fournisseurs.csv|xlsx`: produit_id, fournisseur, prix_unitaire, delai_jours
(fake data for the demo; an `.xlsx` with the same columns wins over the `.csv`).

## Run

```bash
python -m orkestria.cli                       # terminal demo (default request)
python -m orkestria.cli "Bghit plan d'achat dyal zit w sokkar l simana, budget 3000"
python -m orkestria.cli --offline             # without Gemini
uvicorn orkestria.api:app --reload --port 8001   # API, docs at http://localhost:8001/docs
pytest                                        # tests (never call Gemini)
```

## API for the team

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/health` | | `{ok, gemini, model}` |
| POST | `/plans` | `{"demande": "..."}` | plan with `thread_id`, `statut: en_attente_validation`, `intent`, `propositions`, `budget`, `explication`, `avertissements` |
| GET | `/plans/{thread_id}` | | current state of the plan |
| POST | `/plans/{thread_id}/decisions` | `{"decisions": [{"produit_id": "P003", "decision": "accepte"}, {"produit_id": "P001", "decision": "modifie", "qte": 30, "fournisseur": "Distri Atlas"}, {"produit_id": "P005", "decision": "rejete", "commentaire": "..."}]}` | `statut: termine`, `lignes_finales`, `bons_de_commande`, `journal`, `statistiques` (% accepte / modifie / rejete) |

Each proposition has `alternatives` (every supplier with price, delay, total and
`rupture_avant_livraison`) for the comparison table. Plans are kept in RAM
(`MemorySaver`): they are lost when the server restarts, so the backend should
save `journal` and `statistiques` in PostgreSQL.

## Learning files

`test_gemini.py`, `intent_parser.py`, `graph_demo.py`, `graph_validation.py` are the
first steps (kept for learning); the real module is `orkestria/`.
