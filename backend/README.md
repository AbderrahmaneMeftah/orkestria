# OrkestrIA - Backend API

API REST d'**OrkestrIA**, l'orchestrateur d'opérations assisté par IA : le gérant exprime un objectif métier en langage naturel (« Prépare les achats de la semaine prochaine »), l'application le décompose en étapes visibles, prépare des bons de commande, et **aucune commande n'est validée sans approbation humaine explicite**.

Ce dossier contient le serveur (FastAPI + PostgreSQL) : authentification, import des données, workflows, validation des commandes et historique d'audit.

---

## Sommaire

1. [Stack technique](#stack-technique)
2. [Architecture](#architecture)
3. [Installation](#installation)
4. [Configuration](#configuration)
5. [Lancer le serveur](#lancer-le-serveur)
6. [Authentification et rôles](#authentification-et-rôles)
7. [Référence de l'API](#référence-de-lapi)
8. [Parcours de démonstration](#parcours-de-démonstration)
9. [Formats d'import](#formats-dimport)
10. [Règles métier](#règles-métier)
11. [Intégration avec les autres modules](#intégration-avec-les-autres-modules)
12. [Limites connues et feuille de route](#limites-connues-et-feuille-de-route)

---

## Stack technique

| Composant | Technologie |
|---|---|
| Langage | Python 3.13 |
| Framework API | FastAPI + Uvicorn |
| Base de données | PostgreSQL 18 |
| ORM | SQLAlchemy 2 (pilote `psycopg2`) |
| Authentification | JWT (PyJWT) + hachage `bcrypt` |
| Import de données | Pandas + OpenPyXL |

---

## Architecture

```
backend/
├── app/
│   ├── main.py              # Point d'entrée, CORS, enregistrement des routeurs
│   ├── database.py          # Connexion PostgreSQL, session SQLAlchemy
│   ├── security.py          # Hachage des mots de passe, création/lecture des JWT
│   ├── dependencies.py      # get_current_user, require_roles
│   ├── models/              # Tables : user, product, supplier, workflow, order, approval
│   ├── schemas/             # Formats JSON (Pydantic) des requêtes et réponses
│   ├── routers/             # Routes : auth, imports, products, dashboard,
│   │                        #          workflows, chat, orders, history
│   └── services/
│       ├── import_service.py      # Lecture et import Excel/CSV
│       └── mock_orchestrator.py   # Orchestrateur SIMULÉ (voir section Intégration)
├── requirements.txt
├── .env.example
├── produits_test.csv        # Données de test
└── fournisseurs_test.csv    # Données de test
```

### Modèle de données

| Table | Rôle |
|---|---|
| `users` | Comptes, rôle (`admin`, `manager`, `employee`), mot de passe haché |
| `products` | Produits, stock actuel, stock de sécurité, ventes moyennes hebdomadaires |
| `suppliers` | Offres fournisseurs par produit : prix unitaire, délai, fournisseur prioritaire |
| `workflows` | Demandes du gérant : objectif, statut, étapes (JSON), recommandation, anomalies |
| `orders` | Bons de commande préparés : produit, fournisseur, quantité, montant, statut |
| `approvals` | Décisions humaines : valideur, décision, modifications, commentaire, date |

Les tables sont créées automatiquement au démarrage du serveur.

---

## Installation

**Prérequis :** Python 3.13, PostgreSQL 18, Git.

```bash
# 1. Cloner le dépôt et entrer dans le dossier backend
git clone https://github.com/AbderrahmaneMeftah/orkestria.git
cd orkestria/backend

# 2. Créer et activer l'environnement virtuel (Windows PowerShell)
python -m venv venv
venv\Scripts\Activate.ps1

# 3. Installer les dépendances
pip install -r requirements.txt
```

Sous PowerShell, si l'activation est bloquée :

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

**Créer la base de données :**

```bash
psql -U postgres -c "CREATE DATABASE orkestria_db;"
```

---

## Configuration

Copier le modèle puis renseigner vos valeurs :

```bash
copy .env.example .env
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | Adresse PostgreSQL, au format `postgresql+psycopg2://utilisateur:motdepasse@localhost:5432/orkestria_db` |
| `SECRET_KEY` | Clé secrète de signature des JWT |

Générer une clé secrète :

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

> Le fichier `.env` contient des secrets : il est ignoré par Git et ne doit **jamais** être publié.

### Module IA (Gemini + LangGraph)

Le chat (`POST /chat`) utilise le module IA du dossier `ai/`. Ses dépendances sont déjà dans `requirements.txt`.

**Après une mise à jour du dépôt** (par exemple quand le module IA a été ajouté), refaire une fois :

```bash
git pull
cd backend
venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**Clé Gemini :** créer le fichier `ai/.env` (dans le dossier `ai/`, pas `backend/`) :

```bash
GEMINI_API_KEY=votre_cle          # https://aistudio.google.com/apikey
GEMINI_MODEL=gemini-3.5-flash-lite
```

| Variable | Où | Effet |
|---|---|---|
| `GEMINI_API_KEY` | `ai/.env` | Sans clé, l'IA fonctionne quand même en mode secours (règles simples, sans Gemini) |
| `ORKESTRIA_AI=0` | `backend/.env` | Force l'ancien orchestrateur simulé |
| `ORKESTRIA_OFFLINE=1` | `ai/.env` | Désactive Gemini (démo sans internet) |

Si le module IA plante, le backend revient automatiquement à l'orchestrateur simulé : la démo ne s'arrête jamais.

**Données de démo** (comptes du frontend avec le mot de passe `Atlas@2026!` + produits et fournisseurs fictifs lus dans `tools/data/maroc/`) :

```bash
python seed_demo.py           # 40 produits, 80 offres (produits.xlsx / fournisseurs.xlsx)
python seed_demo.py --reset   # vide d'abord produits, fournisseurs et workflows
python seed_demo.py --full    # gros jeu : 4 303 produits, 8 606 offres (*_full.xlsx)
```

Pour changer les données : modifier l'Excel, relancer le script (ou bouton « Importer Excel/CSV » du dashboard), rafraîchir la page.

Le frontend lit aussi `GET /suppliers` (toutes les offres fournisseur avec le SKU du produit) pour la page de comparaison.

**Tests** (base SQLite temporaire, sans PostgreSQL ni Gemini) :

```bash
python -m pytest tests -q
```

---

## Lancer le serveur

```bash
uvicorn app.main:app --reload
```

- API : `http://127.0.0.1:8000`
- Documentation interactive (Swagger) : `http://127.0.0.1:8000/docs`

Pour rendre l'API accessible aux autres appareils du même réseau :

```bash
uvicorn app.main:app --reload --host 0.0.0.0
```

---

## Authentification et rôles

L'authentification repose sur un **JWT** (valable 8 heures). Après `POST /auth/login`, le client envoie le token dans l'en-tête de chaque requête :

```
Authorization: Bearer <access_token>
```

Dans Swagger, le bouton **Authorize** permet de coller le token (sans le mot `Bearer`).

| Rôle | Droits |
|---|---|
| `admin` | Tous les droits, dont l'import et la validation des commandes |
| `manager` | Dashboard, chat, workflows, import, validation des commandes, historique |
| `employee` | Consultation de ses propres workflows et commandes, sans droit d'approbation |

---

## Référence de l'API

Toutes les routes, sauf `/`, `/auth/register` et `/auth/login`, exigent un token valide.

### Auth

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/auth/register` | Crée un utilisateur |
| `POST` | `/auth/login` | Renvoie le token JWT et les infos de l'utilisateur |
| `GET` | `/auth/me` | Renvoie l'utilisateur connecté |

### Import (admin, manager)

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/import/products` | Importe un fichier `.csv` ou `.xlsx` de produits (création ou mise à jour par `sku`) |
| `POST` | `/import/suppliers` | Importe les offres fournisseurs ; renvoie aussi les `sku` inconnus ignorés |

### Données et tableau de bord

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/products` | Liste des produits, avec `status` : `alerte` si stock < stock de sécurité, sinon `ok` |
| `GET` | `/dashboard/summary` | Indicateurs (produits à surveiller, actions à valider, commandes en attente, workflows terminés) et alertes |

### Workflows

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/workflows` | Crée une demande (`en_cours`, sans étapes) |
| `GET` | `/workflows` | Liste ; filtre optionnel `?status=` ; un employé ne voit que les siens |
| `GET` | `/workflows/{id}` | Détail : objectif, étapes, recommandation, anomalies |

Statuts : `en_cours`, `a_valider`, `termine`, `refuse`.

### Chat (assistant)

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/chat` | Reçoit un message en langage naturel, renvoie le workflow (étapes visibles) et les bons de commande préparés |

Requête :

```json
{ "message": "Prépare les achats de la semaine prochaine et compare les fournisseurs" }
```

### Commandes et validation humaine

| Méthode | Route | Rôle requis | Description |
|---|---|---|---|
| `GET` | `/orders` | tous | Liste ; filtres optionnels `?workflow_id=` et `?status=` |
| `POST` | `/orders/{id}/decision` | admin, manager | Approuve, modifie ou refuse une commande |

Corps de `POST /orders/{id}/decision` :

```json
{
  "decision": "modifie",
  "quantity": 30,
  "supplier_id": 2,
  "comment": "Texte libre optionnel"
}
```

- `decision` : `approuve`, `modifie` ou `refuse`.
- `quantity` et `supplier_id` ne servent que pour `modifie` ; le prix, le délai et le total sont recalculés.
- Une commande ne peut être traitée **qu'une seule fois** (sinon `400`).
- Quand toutes les commandes d'un workflow sont traitées, il passe à `termine` (au moins une approuvée) ou `refuse`.

Statuts de commande : `brouillon`, `a_valider`, `approuve`, `refuse`.

### Historique (admin, manager)

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/history` | Journal d'audit des décisions : valideur, date, produit, fournisseur, quantité, montant, modifications, commentaire. Filtre optionnel `?decision=` |

---

## Parcours de démonstration

1. **Connexion** du gérant : `POST /auth/login`.
2. **Import** des données : `POST /import/products`, puis `POST /import/suppliers`.
3. **Tableau de bord** : `GET /dashboard/summary` (alertes de stock faible).
4. **Demande** dans l'assistant : `POST /chat`.
5. **Revue** des commandes préparées : `GET /orders?workflow_id=...`.
6. **Décision** du gérant (approuver, modifier, refuser) : `POST /orders/{id}/decision`.
7. **Traçabilité** : `GET /history`.

Compte de démonstration à créer via `POST /auth/register` :

```json
{
  "email": "gerant@orkestria.ma",
  "password": "demo1234",
  "full_name": "Gérant Démo",
  "role": "manager"
}
```

---

## Formats d'import

Les noms de colonnes sont insensibles à la casse. Les fichiers CSV peuvent utiliser `,` ou `;` comme séparateur.

**`produits`** : `sku`, `name`, `current_stock`, `safety_stock`, `avg_weekly_sales`

```csv
sku,name,current_stock,safety_stock,avg_weekly_sales
P001,Farine 25kg,12,20,15
```

**`fournisseurs`** : `name`, `sku`, `unit_price`, `delivery_days`, `is_priority`

```csv
name,sku,unit_price,delivery_days,is_priority
Fournisseur A,P001,180,2,true
```

Importer les **produits avant les fournisseurs** : chaque offre est rattachée à un produit existant par son `sku`. Réimporter un fichier met à jour les lignes existantes sans créer de doublons.

---

## Règles métier

Valeurs actuellement codées dans `app/services/mock_orchestrator.py` (elles viendront de la « Business Memory » dans une version ultérieure) :

| Règle | Valeur |
|---|---|
| Budget maximal sans accord direction | 20 000 DH |
| Délai de livraison maximal | 3 jours |
| Horizon de couverture | 1 semaine |

Calcul de la quantité à commander :

```
quantité = ventes hebdomadaires × semaines + stock de sécurité - stock actuel
```

Si le résultat est négatif ou nul, aucune commande n'est préparée. Le fournisseur retenu est le **moins cher parmi ceux qui respectent le délai maximal** ; si aucun ne le respecte, le plus rapide est choisi et une anomalie est signalée. Un dépassement de budget est également signalé dans `anomalies`.

---

## Intégration avec les autres modules

L'orchestrateur actuel est une **simulation** qui s'appuie sur les vraies données de la base. Le contrat de l'API est stable : les modules suivants se branchent sans que le frontend ait à changer.

| Module | Point d'intégration |
|---|---|
| **IA / orchestration** (Gemini + LangGraph) | **Branché.** `POST /chat` appelle `run_orchestrator()` de `app/services/ai_orchestrator.py` : il lit produits et fournisseurs en base, lance le graphe de `ai/orkestria` (Gemini comprend la demande et rédige la recommandation, les calculs restent en Python), enregistre le `thread_id` et crée les commandes `a_valider`. Quand plus aucune commande n'attend, `finalize_workflow()` reprend le graphe avec les décisions du gérant et ajoute l'étape « Validation humaine » avec le % accepté / modifié / rejeté. Si le module IA est absent ou échoue, on revient automatiquement à `run_mock_orchestrator()` ; `ORKESTRIA_AI=0` dans `.env` force la simulation. La clé Gemini se lit dans `ai/.env`. |
| **Fonctions métier** (`read_excel`, `analyze_stock`, `calculate_quantity`, `compare_suppliers`, `check_budget`, `create_order_draft`) | Appelées depuis l'orchestrateur à la place de la logique provisoire. |
| **Frontend** | Consomme les routes ci-dessus. L'URL de base est celle du serveur ; le CORS est ouvert pendant le développement. Le détail de chaque format JSON est visible sur `/docs`. |

---

## Limites connues et feuille de route

**Limites actuelles**

- Le graphe IA garde sa pause en mémoire : si le serveur redémarre avant la validation, les décisions sont bien enregistrées mais l'étape de statistiques IA n'est pas ajoutée.
- `POST /auth/register` est ouverte à tous pour faciliter la démonstration.
- Le CORS autorise toutes les origines (`*`).
- Les règles métier sont fixées dans le code, pas encore éditables.
- Pas de migrations de base de données : les tables sont créées au démarrage, un changement de modèle demande de les recréer.

**À prévoir avant une mise en production**

- Restreindre l'inscription (réservée à l'administrateur) et le CORS à l'adresse du frontend.
- Ajouter des migrations (Alembic) et des tests automatisés.
- Stocker les règles métier en base (Business Memory) et les rendre modifiables.
- Déployer le backend et la base sur un hébergeur.
- Connecteurs Sage / Odoo, rapports avancés.
