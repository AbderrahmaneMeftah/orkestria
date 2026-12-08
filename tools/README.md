# 📋 OrkestrIA — Responsabilités du Membre 4 (Data & Business Logic Engineer)

Ce document présente en détail les 7 tâches réalisées par le **Membre 4 — Data & Business Logic Engineer** dans le cadre du projet **OrkestrIA**. Il est destiné aux autres membres de l'équipe pour comprendre le périmètre, les fonctionnalités développées, les règles métier appliquées et la manière d'exécuter les tests.

---

## 1. Contexte du projet

OrkestrIA est un projet de gestion logistique et d'approvisionnement. Le Membre 4 est responsable de la **couche données et logique métier** : lecture des fichiers Excel, analyse des stocks, calcul des quantités à commander, estimation des besoins à partir des ventes historiques, comparaison des fournisseurs et vérification des règles métier (budget, délai de livraison, stock de sécurité).

---

## 2. Architecture des fichiers

```
OrkestrIA/
├── data/
│   ├── produits.xlsx          # Référentiel des produits (10 références)
│   ├── fournisseurs.xlsx      # Référentiel des fournisseurs (20 offres, 2 par produit)
│   └── ventes.xlsx            # Historique des ventes de démonstration (50 lignes, fictives)
├── Python_Files/
│   ├── data_logic.py          # Cœur de la logique métier (7 fonctions)
│   ├── test_budget.py         # Tests de check_budget()
│   ├── test_compare_suppliers.py  # Tests de compare_suppliers()
│   ├── test_quantite.py       # Tests de calculate_quantity()
│   ├── test_livraison1.py     # Tests de read_excel() + analyze_stock()
│   ├── test_order_draft.py    # Tests de create_order_draft()
│   └── test_sales.py          # Tests de analyze_sales() (Tâche 5)
└── Notebooks/
    └── 01_Data_Exploration.ipynb  # Notebook d'exploration et de validation des tests
```

---

## 3. Détail des 7 tâches

### Tâche 1 — Préparer les fichiers Excel/CSV de démonstration

**Objectif :** Fournir les fichiers sources de données utilisés par l'ensemble des fonctions du Membre 4.

**Fichiers créés :**
*   `data/produits.xlsx` — 10 produits avec les colonnes : `sku`, `name`, `current_stock`, `safety_stock`, `avg_weekly_sales`.
*   `data/fournisseurs.xlsx` — 20 offres fournisseurs (exactement 2 par produit) avec les colonnes : `sku`, `name`, `unit_price`, `delivery_days`, `is_priority`. Un seul fournisseur prioritaire par produit.
*   `data/ventes.xlsx` — Historique de ventes de démonstration (Tâche 5) avec les colonnes : `date`, `sku`, `quantite_vendue`.

**Contraintes :** Les données de vente sont **fictives** et clairement identifiées comme données de démonstration. Elles ne représentent pas des ventes réelles.

---

### Tâche 2 — Développer la lecture et le traitement des fichiers Excel

**Fonction développée :** `read_excel(path, type_fichier=None, feuille=0)`

**Objectif :** Lire un fichier Excel et le nettoyer selon le contrat de colonnes du Backend (miroir du schéma SQLAlchemy, sans les `id` et `created_at`).

**Comportement :**
*   Déduit automatiquement le type de fichier (`produits` ou `fournisseurs`) à partir du nom du fichier.
*   Normalise les entêtes (minuscules, suppression des espaces et accents parasites).
*   Supprime les lignes entièrement vides et les colonnes fantômes (nommées "Unnamed").
*   Vérifie que toutes les colonnes obligatoires sont présentes.
*   Convertit les colonnes numériques de manière stricte (`pd.to_numeric` avec `errors="coerce"`).
*   Valide l'unicité des SKU pour les produits.
*   Lève des exceptions explicites (`FileNotFoundError`, `ValueError`) en cas de problème.

**Colonnes produits :**
```
sku, name, current_stock, safety_stock, avg_weekly_sales
```

**Colonnes fournisseurs :**
```
sku, name, unit_price, delivery_days, is_priority
```

**Tests :** `test_livraison1.py` valide la lecture des deux fichiers, la conformité des colonnes, l'absence de valeurs nulles, l'unicité des SKU et la gestion des erreurs (colonne manquante, SKU dupliqué, valeur non numérique, type de fichier indéductible).

---

### Tâche 3 — Analyser les stocks disponibles

**Fonction développée :** `analyze_stock(produits)`

**Objectif :** Identifier les produits dont le stock actuel est **strictement inférieur** au stock de sécurité.

**Règle métier :** Un produit dont `current_stock == safety_stock` n'est **pas** en alerte (la règle interdit de descendre *sous* le stock de sécurité, mais être pile au niveau n'est pas une alerte critique).

**Colonnes retournées :**
*   `sku`, `name`, `current_stock`, `safety_stock`, `avg_weekly_sales`
*   `ecart` : `safety_stock - current_stock` (toujours > 0 pour les alertes)
*   `couverture` : `current_stock / avg_weekly_sales` (en semaines, arrondi à 2 décimales)

**Tri :** Par gravité décroissante (écart le plus grand en premier).

**Tests :** `test_livraison1.py` vérifie que 3 produits sont en alerte (SKU-001, SKU-003, SKU-005), que SKU-007 (stock égal au seuil) n'est pas en alerte, et que le tri est correct.

---

### Tâche 4 — Calculer les quantités à commander

**Fonction développée :** `calculate_quantity(produit, semaines, commandes_en_cours=0)`

**Objectif :** Calculer la quantité à commander pour couvrir `semaines` de ventes tout en respectant le stock de sécurité.

**Formule :**
```
quantite = avg_weekly_sales × semaines + safety_stock - current_stock - commandes_en_cours
```

**Comportement :**
*   Si le résultat est ≤ 0, retourne 0 (plancher à zéro).
*   Arrondi supérieur (`math.ceil`) car la colonne `orders.quantity` est un Integer côté Backend.
*   Accepte un dict, une Series pandas ou un objet avec les champs requis.
*   Valide que `semaines >= 0` et `commandes_en_cours >= 0`.
*   Lève `ValueError` en cas de champ manquant, non numérique ou valeur négative.

**Propriété vérifiée (tant que le plancher à 0 n'est pas atteint) :**
```
current_stock + quantite - avg_weekly_sales × semaines == safety_stock
```

**Tests :** `test_quantite.py` valide le calcul sur 10 produits sur 1 semaine, la conservation du stock de sécurité après commande, le plancher à 0, les cas limites (0 semaine, commandes en cours, besoin exactement nul, arrondi supérieur) et la complémentarité avec `analyze_stock()`.

---

### Tâche 5 — Analyser les ventes et estimer les besoins

**Fonction développée :** `analyze_sales(ventes_path, produits_path=None)`

**Objectif :** Analyser les ventes historiques et calculer la moyenne hebdomadaire des ventes par SKU, afin de pouvoir remplacer progressivement la valeur `avg_weekly_sales` saisie manuellement dans `produits.xlsx` par une valeur calculée à partir des ventes réelles.

**Règle de calcul validée avec l'utilisateur :**
*   **Période d'observation globale fixe :** du 01/11/2026 au 05/12/2026.
*   **Durée :** 5 semaines (34 jours, la semaine partielle compte comme une semaine complète).
*   **Moyenne hebdomadaire par SKU :** `total_vendu / 5`, arrondi à l'entier le plus proche.
*   **Cas particulier :** si la période couvre un seul jour, compter 1 semaine (évite la division par zéro).

**Comportement :**
*   Lit le fichier de ventes (`date`, `sku`, `quantite_vendue`).
*   Valide les dates (aucune date invalide).
*   Valide les SKU (aucun SKU vide, aucun SKU inconnu par rapport à `produits.xlsx`).
*   Valide les quantités (pas de cellule vide, pas de valeur non numérique, pas de quantité négative).
*   Détecte les lignes dupliquées (même date + même SKU).
*   Regroupe les ventes par SKU, calcule le total et la moyenne hebdomadaire.
*   Retourne un DataFrame trié par SKU avec les colonnes : `sku`, `total_vendu`, `semaines_couvertes`, `moyenne_hebdomadaire`.

**Fichier de données :** `data/ventes.xlsx` — 50 lignes de ventes fictives pour les 10 produits sur la période du 01/11/2026 au 05/12/2026.

**Tests :** `test_sales.py` valide la lecture, le regroupement par SKU, les totaux, les moyennes hebdomadaires, les SKU inconnus, les dates invalides, les quantités manquantes/non numériques/négatives, les lignes dupliquées, les colonnes manquantes et le fichier introuvable.

**Résultat des tests (Google Colab) :** Tous les tests passent avec succès.

---

### Tâche 6 — Comparer les fournisseurs selon les prix et les délais

**Fonction développée :** `compare_suppliers(product_id, fournisseurs)`

**Objectif :** Sélectionner le fournisseur éligible le moins cher pour un produit donné.

**Règles de sélection :**
*   `delivery_days <= 3` est obligatoire (délai maximal de 3 jours).
*   Parmi les fournisseurs éligibles, choisir celui ayant le `unit_price` minimal.
*   Un fournisseur plus lent n'est **jamais** sélectionné, même s'il est moins cher.
*   En cas d'égalité de prix, tri secondaire stable par nom (déterministe).

**Valeur de retour :**
*   `status='ok'` avec le fournisseur choisi.
*   `status='aucun_fournisseur'` si le SKU n'existe pas dans le fichier.
*   `status='aucun_fournisseur_eligible'` si tous les fournisseurs dépassent 3 jours de délai.

**Contrainte importante :** La fonction utilise le `sku` comme identifiant (mapping `products.sku -> products.id` à faire côté Backend ultérieurement). Aucun identifiant numérique n'est fabriqué.

**Tests :** `test_compare_suppliers.py` valide le choix du moins cher éligible, le rejet d'un fournisseur trop lent même s'il est moins cher, l'absence de fournisseur éligible, l'absence de fournisseur pour un SKU, et la gestion des erreurs (colonnes manquantes, données invalides, objet non DataFrame).

---

### Tâche 7 — Vérifier les règles métier

**Fonctions développées :** `check_budget()` et `create_order_draft()`

#### 7a. `check_budget(montant_total, budget_max=20000)`

**Règle métier :**
*   Budget maximal : 20 000 DH.
*   Si `montant_total <= budget_max` : statut `"respecte"`, aucune validation requise.
*   Si `montant_total > budget_max` : statut `"dépassement"`, validation du responsable requise.
*   Un dépassement ne signifie **pas** un rejet automatique de la commande.

**Retour :** Dictionnaire avec `montant_total`, `budget_max`, `statut`, `validation_requise`, `dépassement`.

**Tests :** `test_budget.py` valide les cas de succès (10 000, 20 000, 20 500, 25 000, 0 DH) et les cas d'erreur (montant négatif, non numérique, budget_max nul/négatif, valeur booléenne).

#### 7b. `create_order_draft(produit, fournisseur, quantite, budget_max=20000)`

**Objectif :** Préparer un brouillon de commande à partir d'un produit et d'un fournisseur réels, sans accès à la base de données.

**Règles métier :**
*   `product_id` et `supplier_id` sont lus sur les enregistrements fournis (jamais fabriqués).
*   Le fournisseur doit être rattaché au même produit (`fournisseur.product_id == produit.id`).
*   `delivery_days` doit être <= 3 (délai maximal de livraison).
*   `quantity` doit être un entier strictement positif.
*   `unit_price` doit être un nombre strictement positif.
*   Le budget est vérifié via `check_budget()`.
*   Statut : `"brouillon"` si budget respecté, `"a_valider"` si dépassement (jamais de rejet automatique).

**Retour :** Dictionnaire avec `product_id`, `supplier_id`, `quantity`, `unit_price`, `total_amount`, `delivery_days`, `status`, `budget_check`.

**Tests :** `test_order_draft.py` valide la cohérence des champs, le statut brouillon vs à_valider, la conservation du résultat de `check_budget`, et les erreurs (fournisseur rattaché à un autre produit, quantité nulle/négative/booléenne, prix négatif/non numérique/booléen, identifiants manquants ou nuls, délai invalide).

---

## 4. Règles métier résumées

| Règle | Valeur | Fonction concernée |
|-------|--------|-------------------|
| Budget maximal | 20 000 DH | `check_budget()` |
| Délai de livraison maximal | 3 jours | `compare_suppliers()`, `create_order_draft()` |
| Stock de sécurité | Seuil plancher (ne pas descendre sous) | `analyze_stock()`, `calculate_quantity()` |
| Période d'observation ventes | 01/11/2026 au 05/12/2026 (5 semaines) | `analyze_sales()` |
| Moyenne hebdomadaire | `total_vendu / 5`, arrondi au plus proche | `analyze_sales()` |

---

## 5. Comment exécuter les tests

Tous les fichiers de tests se trouvent dans `Python_Files/`.

**Prérequis :** Python 3 avec `pandas` et `openpyxl` installés.

```bash
# Depuis le dossier Python_Files/
python test_budget.py
python test_compare_suppliers.py
python test_quantite.py
python test_livraison1.py
python test_order_draft.py
python test_sales.py
```

Chaque script affiche `OK` ou `ECHEC` pour chaque test, puis un récapitulatif final (`X réussis / Y — Z échec(s)`). Le code de sortie est `0` si tous les tests passent, `1` sinon.

**Notebook :** Le notebook `Notebooks/01_Data_Exploration.ipynb` contient également l'exécution des tests et leurs résultats.

---

## 6. Contraintes respectées

*   Aucune des six fonctions déjà validées (`read_excel`, `analyze_stock`, `calculate_quantity`, `compare_suppliers`, `check_budget`, `create_order_draft`) n'a été modifiée.
*   Aucun accès au Backend, FastAPI ou SQLAlchemy.
*   Aucune table SQL créée, aucun modèle SQLAlchemy modifié.
*   Aucun fichier existant supprimé.
*   Les données de vente dans `ventes.xlsx` sont des **données de démonstration fictives**, clairement identifiées comme telles.
*   Les identifiants utilisés dans les tests sont des fixtures de test, pas des identifiants de base de données réels.

---

## 7. Contact et responsabilité

**Responsable :** Membre 4 — Data & Business Logic Engineer  
**Périmètre :** Lecture de données Excel, analyse des stocks, calcul des quantités, analyse des ventes, comparaison des fournisseurs, vérification des règles métier (budget, délai, stock de sécurité).

Ce document ne couvre pas les responsabilités du Membre Backend (base de données, API, modèles SQLAlchemy).
