<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/20dff3f0-69f3-47dc-bd8e-a141fca609a7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Connexion au backend OrkestrIA

Au login, le frontend appelle le backend FastAPI (`backend/`) à l'adresse `VITE_API_URL`
(fichier `frontend/.env.local`, par défaut `http://127.0.0.1:8000`).

- **Backend joignable** : produits, fournisseurs, workflows, bons de commande et historique viennent de la base ;
  l'AI Assistant envoie la demande à `POST /chat` (orchestrateur IA Gemini + LangGraph) ;
  « Approuver » / « Refuser » enregistre chaque ligne via `POST /orders/{id}/decision`.
- **Backend injoignable** : l'application garde les données de démonstration (`src/data/mockData.ts`).

Démo complète en local :

```bash
# 1. backend (dans backend/, venv activé)
python seed_demo.py          # comptes démo (mot de passe Atlas@2026!) + produits/fournisseurs de test
uvicorn app.main:app --reload

# 2. frontend (dans frontend/)
npm install --legacy-peer-deps
npm run dev                  # http://localhost:3000
```

Le code de liaison est dans `src/api/backend.ts`.
