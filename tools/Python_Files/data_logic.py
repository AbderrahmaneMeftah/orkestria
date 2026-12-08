"""
OrkestrIA — Data & Business Logic
Livraison 1 : lecture / nettoyage des fichiers Excel + analyse des stocks.

Conventions :
  - Les colonnes produites sont exactement celles des tables SQLAlchemy
    (products, suppliers). Aucun renommage.
  - Les fichiers Excel portent la cle naturelle `sku`. La correspondance
    sku -> products.id se fait a l'import, jamais dans le fichier.
"""

from __future__ import annotations

import math
import os

import pandas as pd

# --------------------------------------------------------------------------- #
# Contrats de colonnes (miroir du schema Backend, hors id / created_at)
# --------------------------------------------------------------------------- #

COLONNES_PRODUITS = [
    "sku",
    "name",
    "current_stock",
    "safety_stock",
    "avg_weekly_sales",
]

COLONNES_FOURNISSEURS = [
    "sku",
    "name",
    "unit_price",
    "delivery_days",
    "is_priority",
]

COLONNES_NUMERIQUES_PRODUITS = ["current_stock", "safety_stock", "avg_weekly_sales"]
COLONNES_NUMERIQUES_FOURNISSEURS = ["unit_price", "delivery_days"]

# Colonnes attendues pour chaque type de fichier
_SCHEMAS = {
    "produits": (COLONNES_PRODUITS, COLONNES_NUMERIQUES_PRODUITS),
    "fournisseurs": (COLONNES_FOURNISSEURS, COLONNES_NUMERIQUES_FOURNISSEURS),
}


# --------------------------------------------------------------------------- #
# 1. read_excel()
# --------------------------------------------------------------------------- #

def _normaliser_entetes(df: pd.DataFrame) -> pd.DataFrame:
    """Met les entetes en minuscules, sans espaces ni accents parasites."""
    df.columns = (
        [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    )
    return df


def read_excel(
    path: str,
    type_fichier: str | None = None,
    feuille: int | str = 0,
) -> pd.DataFrame:
    """
    Lit un fichier Excel OrkestrIA et le nettoie.

    Parametres
    ----------
    path : str
        Chemin du fichier (.xlsx).
    type_fichier : {"produits", "fournisseurs", None}
        Si fourni, verifie que toutes les colonnes du contrat sont presentes
        et convertit les colonnes numeriques. Si None, deduit du nom de fichier.
    feuille : int | str
        Feuille a lire (0 par defaut = premiere feuille de donnees).

    Retour
    ------
    pandas.DataFrame
        Donnees nettoyees, colonnes conformes au schema Backend.

    Leves
    -----
    FileNotFoundError
        Si le fichier n'existe pas.
    ValueError
        Si une colonne obligatoire manque, si un sku est vide ou duplique,
        ou si une valeur numerique n'est pas convertible.
    """
    # --- deduction du type a partir du nom de fichier (avant la verification d'existence)
    if type_fichier is None:
        nom = str(path).lower()
        if "produit" in nom:
            type_fichier = "produits"
        elif "fournisseur" in nom:
            type_fichier = "fournisseurs"
        else:
            raise ValueError(
                "Impossible de deduire le type de fichier depuis le nom. "
                "Passez type_fichier='produits' ou 'fournisseurs'."
            )

    if type_fichier not in _SCHEMAS:
        raise ValueError(
            f"type_fichier inconnu : {type_fichier!r}. "
            f"Attendu : {list(_SCHEMAS)}."
        )

    colonnes_attendues, colonnes_numeriques = _SCHEMAS[type_fichier]

    # --- verification d'existence avec un message utile
    #     (sous Colab, un chemin Drive mal ecrit est l'erreur la plus frequente)
    if not os.path.exists(path):
        dossier = os.path.dirname(os.path.abspath(path))
        if os.path.isdir(dossier):
            presents = sorted(
                f for f in os.listdir(dossier)
                if f.lower().endswith((".xlsx", ".xlsm", ".xls", ".csv"))
            )
            detail = (
                f"Fichiers tableur presents dans ce dossier : {presents}"
                if presents else "Aucun fichier tableur dans ce dossier."
            )
        else:
            detail = "Ce dossier n'existe pas (Drive monte ? drive.mount execute ?)."
        raise FileNotFoundError(
            f"Fichier introuvable : {path}\n"
            f"Dossier inspecte  : {dossier}\n"
            f"{detail}"
        )

    # --- lecture brute
    df = pd.read_excel(path, sheet_name=feuille)
    df = _normaliser_entetes(df)

    # --- nettoyage structurel
    df = df.dropna(how="all")          # lignes entierement vides
    df = df.loc[:, ~df.columns.str.startswith("unnamed")]  # colonnes fantomes
    df = df.dropna(subset=["sku"])     # une ligne sans sku n'a pas de sens

    # --- verification du contrat de colonnes
    manquantes = [c for c in colonnes_attendues if c not in df.columns]
    if manquantes:
        raise ValueError(
            f"{type_fichier}.xlsx : colonnes manquantes {manquantes}. "
            f"Attendu {colonnes_attendues}, trouve {list(df.columns)}."
        )

    # on ne garde que le contrat (+ ordre du contrat)
    df = df[colonnes_attendues].copy()

    # --- nettoyage des chaines
    for col in df.columns:
        if df[col].dtype == object:
            df[col] = df[col].astype(str).str.strip()
            # un 'nan' textuel issu d'une cellule vide -> NaN reel
            df[col] = df[col].replace({"nan": pd.NA, "None": pd.NA, "": pd.NA})

    # --- conversion numerique stricte
    for col in colonnes_numeriques:
        avant = df[col]
        df[col] = pd.to_numeric(df[col], errors="coerce")
        cassees = df[col].isna() & avant.notna()
        if cassees.any():
            lignes = df.loc[cassees, "sku"].tolist()
            raise ValueError(
                f"{type_fichier}.xlsx : valeurs non numeriques dans "
                f"'{col}' pour les sku {lignes}."
            )

    # --- controle d'unicite : ici une ligne = un produit
    if type_fichier == "produits":
        dupes = df.loc[df["sku"].duplicated(), "sku"].tolist()
        if dupes:
            raise ValueError(f"produits.xlsx : sku dupliques {dupes}.")

    # --- pas d'indexation sur sku : sku reste une colonne ordinaire.
    #     Un DataFrame ou 'sku' est a la fois index et colonne provoque
    #     ValueError: 'sku' is both an index level and a column label.
    #     Pour un lookup rapide en FastAPI : df.set_index('sku') a l'appelant.
    return df


# --------------------------------------------------------------------------- #
# 2. analyze_stock()
# --------------------------------------------------------------------------- #

def analyze_stock(produits: pd.DataFrame) -> pd.DataFrame:
    """
    Identifie les produits dont current_stock < safety_stock.

    Parametres
    ----------
    produits : pandas.DataFrame
        Sortie de read_excel(...) pour produits.xlsx, ou tout DataFrame
        contenant au moins les colonnes du contrat produits.

    Retour
    ------
    pandas.DataFrame
        Sous-ensemble des produits en alerte, trie par gravite decroissante
        (le plus grand ecart en premier), avec deux colonnes ajoutees :

        - ecart        : safety_stock - current_stock  (toujours > 0 ici,
                         plus il est grand, plus l'alerte est grave)
        - couverture   : current_stock / avg_weekly_sales  (en semaines)

    Un produit dont current_stock == safety_stock n'est PAS en alerte
    (la regle metier interdit de descendre *sous* le stock de securite).
    """
    manquantes = [c for c in COLONNES_PRODUITS if c not in produits.columns]
    if manquantes:
        raise ValueError(
            f"analyze_stock : colonnes manquantes {manquantes}. "
            f"Attendu {COLONNES_PRODUITS}."
        )

    en_alerte = produits[produits["current_stock"] < produits["safety_stock"]].copy()

    en_alerte["ecart"] = en_alerte["safety_stock"] - en_alerte["current_stock"]

    # couverture en semaines ; division protegee contre avg_weekly_sales = 0
    ventes = en_alerte["avg_weekly_sales"].replace(0, pd.NA)
    en_alerte["couverture"] = (en_alerte["current_stock"] / ventes).round(2)

    en_alerte = en_alerte.sort_values("ecart", ascending=False).reset_index(drop=True)

    return en_alerte[
        [
            "sku",
            "name",
            "current_stock",
            "safety_stock",
            "avg_weekly_sales",
            "ecart",
            "couverture",
        ]
    ]


# --------------------------------------------------------------------------- #
# 3. calculate_quantity()
# --------------------------------------------------------------------------- #

_CHAMPS_QUANTITE = ("avg_weekly_sales", "safety_stock", "current_stock")


def _lire_champ(produit, cle: str) -> float:
    """Extrait un champ numerique d'un dict, d'une Series pandas ou d'un objet."""
    try:
        valeur = produit[cle]
    except (KeyError, IndexError, TypeError):
        valeur = getattr(produit, cle, None)

    if valeur is None or (isinstance(valeur, float) and math.isnan(valeur)):
        raise ValueError(
            f"calculate_quantity : champ obligatoire {cle!r} absent ou vide. "
            f"Champs requis : {list(_CHAMPS_QUANTITE)}."
        )
    try:
        return float(valeur)
    except (TypeError, ValueError):
        raise ValueError(
            f"calculate_quantity : {cle!r} n'est pas numerique (valeur = {valeur!r})."
        )


def calculate_quantity(produit, semaines: float, commandes_en_cours: int = 0) -> int:
    """
    Calcule la quantite a commander pour couvrir `semaines` de ventes.

        quantite = avg_weekly_sales x semaines
                   + safety_stock
                   - current_stock
                   - commandes_en_cours

    Si le resultat est <= 0, la quantite vaut 0.

    Parametres
    ----------
    produit : dict | pandas.Series | objet
        Un produit. Accepte un dict, une ligne de DataFrame (`df.iloc[0]`,
        `row` d'un `itertuples`) ou un enregistrement SQLAlchemy.
    semaines : int | float
        Horizon de couverture en semaines. >= 0 ; 0 est autorise
        (on ne commande alors que le trou sous le stock de securite).
    commandes_en_cours : int
        Quantite deja en commande pour ce produit. Retiree du besoin.
        Vaut 0 tant que la table `orders` n'est pas branchee.

    Retour
    ------
    int
        Quantite entiere >= 0, arrondie au superieur (`math.ceil`) :
        la colonne `orders.quantity` est un Integer cote Backend et on ne
        commande pas une fraction d'unite. Arrondir au superieur garantit
        de ne jamais sous-commander.

    Propriete verifiee par les tests
    --------------------------------
        current_stock + quantite - avg_weekly_sales x semaines == safety_stock
        (tant que la quantite n'est pas ramenee a 0 par le plancher)

    Attention — analyze_stock() ne repond pas a la meme question
    -------------------------------------------------------------
    `analyze_stock()` repere qui est *sous* le stock de securite aujourd'hui
    (alerte critique). `calculate_quantity()` calcule combien commander pour
    tenir N semaines, ce qui concerne aussi les produits pile au niveau de
    securite mais qui vendent beaucoup. Les deux sorties sont complementaires.
    """
    # --- validation de l'horizon
    if isinstance(semaines, bool) or not isinstance(semaines, (int, float)):
        raise ValueError(f"semaines doit etre un nombre, recu {semaines!r}.")
    if semaines < 0:
        raise ValueError(f"semaines doit etre >= 0, recu {semaines}.")

    # --- validation des commandes en cours
    if isinstance(commandes_en_cours, bool) or not isinstance(commandes_en_cours, (int, float)):
        raise ValueError(
            f"commandes_en_cours doit etre un nombre, recu {commandes_en_cours!r}."
        )
    if commandes_en_cours < 0:
        raise ValueError(
            f"commandes_en_cours doit etre >= 0, recu {commandes_en_cours}."
        )

    # --- lecture des champs du produit
    ventes = _lire_champ(produit, "avg_weekly_sales")
    securite = _lire_champ(produit, "safety_stock")
    actuel = _lire_champ(produit, "current_stock")

    # --- formule
    besoin = ventes * semaines + securite - actuel - commandes_en_cours

    if besoin <= 0:
        return 0

    return math.ceil(besoin)


# --------------------------------------------------------------------------- #
# 4. compare_suppliers()
# --------------------------------------------------------------------------- #

def compare_suppliers(product_id, fournisseurs: pd.DataFrame) -> dict:
    """
    Selectionne le fournisseur eligible le moins cher pour un produit.

    Relation des identifiants :
        fournisseurs.xlsx.sku -> products.sku -> products.id
        -> suppliers.product_id

    Tant que la resolution BDD `products.sku -> products.id` n'est pas
    branchee, `product_id` doit contenir le `sku` du fichier Excel. La
    fonction ne fabrique jamais d'identifiant numerique et ne modifie pas
    le schema Backend.

    Regles :
      - delivery_days <= 3 est obligatoire ;
      - parmi les fournisseurs du produit eligibles, unit_price minimal ;
      - un fournisseur plus lent n'est jamais selectionne, meme moins cher.

    Retourne toujours un resultat structure :
      - status='ok' avec le fournisseur choisi ;
      - status='aucun_fournisseur' si le sku n'existe pas ;
      - status='aucun_fournisseur_eligible' si tous depassent 3 jours.
    """
    if not isinstance(fournisseurs, pd.DataFrame):
        raise TypeError("compare_suppliers : fournisseurs doit etre un DataFrame pandas.")

    colonnes_obligatoires = ["sku", "name", "unit_price", "delivery_days", "is_priority"]
    manquantes = [c for c in colonnes_obligatoires if c not in fournisseurs.columns]
    if manquantes:
        raise ValueError(
            f"compare_suppliers : colonnes manquantes {manquantes}. "
            f"Attendu {colonnes_obligatoires}."
        )

    # Le fichier d'import utilise sku. Il n'y a volontairement aucun mapping
    # invente entre cet identifiant et products.id.
    sku = str(product_id).strip()
    du_produit = fournisseurs[fournisseurs["sku"].astype(str).str.strip() == sku].copy()

    base_resultat = {"product_id": product_id, "sku": sku}
    if du_produit.empty:
        return {**base_resultat, "status": "aucun_fournisseur", "supplier": None}

    # Refuser silencieusement des lignes corrompues : un prix ou un delai
    # invalide ne doit pas influencer le choix.
    prix = pd.to_numeric(du_produit["unit_price"], errors="coerce")
    delais = pd.to_numeric(du_produit["delivery_days"], errors="coerce")
    if prix.isna().any() or delais.isna().any():
        lignes_prix = du_produit.loc[prix.isna(), "name"].tolist()
        lignes_delai = du_produit.loc[delais.isna(), "name"].tolist()
        raise ValueError(
            "compare_suppliers : donnees invalides pour le produit "
            f"{sku!r} ; prix invalides={lignes_prix}, delais invalides={lignes_delai}."
        )
    if (prix < 0).any() or (delais < 0).any():
        raise ValueError(
            f"compare_suppliers : prix et delai doivent etre positifs pour {sku!r}."
        )

    du_produit["_unit_price"] = prix
    du_produit["_delivery_days"] = delais
    eligibles = du_produit[du_produit["_delivery_days"] <= 3]
    if eligibles.empty:
        return {
            **base_resultat,
            "status": "aucun_fournisseur_eligible",
            "supplier": None,
        }

    # Tri secondaire stable par nom pour rendre les ex aequo deterministes.
    choisi = eligibles.sort_values(
        ["_unit_price", "name"], kind="stable"
    ).iloc[0]
    supplier = {
        "sku": str(choisi["sku"]),
        "name": str(choisi["name"]),
        "unit_price": float(choisi["_unit_price"]),
        "delivery_days": int(choisi["_delivery_days"]),
        "is_priority": bool(choisi["is_priority"]),
    }
    return {**base_resultat, "status": "ok", "supplier": supplier}


# --------------------------------------------------------------------------- #
# 5. check_budget()
# --------------------------------------------------------------------------- #

BUDGET_MAX_DEFaut = 20000  # DH


def check_budget(montant_total, budget_max=BUDGET_MAX_DEFaut):
    """
    Vérifie si le montant total d'une commande respecte le budget maximal autorisé.

    Règle métier :
    - Budget maximal : 20 000 DH.
    - Si le montant est inférieur ou égal à 20 000 DH : le budget est respecté.
    - Si le montant dépasse 20 000 DH : une validation du responsable est nécessaire.
    - Un dépassement de budget ne signifie pas un rejet automatique de la commande.

    Paramètres
    ----------
    montant_total : float | int
        Montant total de la commande en DH.
    budget_max : float | int, optionnel
        Budget maximal autorisé. Valeur par défaut = 20000 (DH).

    Retour
    ------
    dict
        Dictionnaire contenant les informations suivantes :
            - montant_total : montant total de la commande (float)
            - budget_max : budget maximal autorisé (float)
            - statut : 'respecte' si montant_total <= budget_max, sinon 'dépassement'
            - validation_requise : True si montant_total > budget_max, sinon False
            - depassement : montant_total - budget_max si dépassement, sinon 0.0

    Levées
    ------
    TypeError : Si montant_total ou budget_max n'est pas numérique.
    ValueError : Si montant_total est négatif, budget_max est négatif ou budget_max est 0.
    """
    # Validation des entrées
    if isinstance(montant_total, bool):
        raise TypeError("montant_total ne peut pas être une valeur booléenne.")
    if isinstance(budget_max, bool):
        raise TypeError("budget_max ne peut pas être une valeur booléenne.")
    if not isinstance(montant_total, (int, float)):
        raise TypeError("montant_total doit être un nombre (int ou float).")
    if not isinstance(budget_max, (int, float)):
        raise TypeError("budget_max doit être un nombre (int ou float).")

    if montant_total < 0:
        raise ValueError("montant_total doit être positif ou nul.")
    if budget_max <= 0:
        raise ValueError("budget_max doit être positif et supérieur à 0.")

    # Calcul du dépassement
    depassement = montant_total - budget_max if montant_total > budget_max else 0.0

    # Statut du budget
    statut = "respecte" if montant_total <= budget_max else "dépassement"
    validation_requise = montant_total > budget_max

    return {
        "montant_total": float(montant_total),
        "budget_max": float(budget_max),
        "statut": statut,
        "validation_requise": validation_requise,
        "dépassement": float(depassement)
    }


# --------------------------------------------------------------------------- #
# 7. analyze_sales()
# --------------------------------------------------------------------------- #

# Période d'observation globale validée avec l'utilisateur.
DATE_DEBUT_VENTES = pd.Timestamp("2026-11-01")
DATE_FIN_VENTES = pd.Timestamp("2026-12-05")


def _calculer_semaines_couvertes(date_debut: pd.Timestamp, date_fin: pd.Timestamp) -> int:
    """
    Calcule le nombre de semaines couvertes par la période.

    Une semaine partielle compte comme une semaine complète.
    Si la période ne couvre qu'un seul jour, retourne 1 (évite la division par zéro).
    """
    jours = (date_fin - date_debut).days
    if jours <= 0:
        return 1
    semaines_completes = jours // 7
    reste = jours % 7
    semaines = semaines_completes + (1 if reste > 0 else 0)
    return max(1, semaines)


def analyze_sales(ventes_path: str, produits_path: str | None = None) -> pd.DataFrame:
    """
    Analyse les ventes historiques et calcule la moyenne hebdomadaire par SKU.

    Règle de calcul validée :
      - Période globale fixe du 01/11/2026 au 05/12/2026 (5 semaines).
      - Moyenne hebdomadaire par SKU = total_vendu / semaines_couvertes,
        arrondie à l'entier le plus proche.
      - Si la période couvre un seul jour, compter 1 semaine.

    Paramètres
    ----------
    ventes_path : str
        Chemin du fichier Excel de ventes (colonnes : date, sku, quantite_vendue).
    produits_path : str | None, optionnel
        Chemin du fichier produits.xlsx utilisé pour valider les SKU des ventes.
        Si None, cherche produits.xlsx dans le même dossier que le fichier de ventes.

    Retour
    ------
    pandas.DataFrame
        Colonnes : sku, total_vendu, semaines_couvertes, moyenne_hebdomadaire.
        Trié par sku.

    Leves
    -----
    FileNotFoundError
        Si le fichier de ventes n'existe pas, ou si produits.xlsx est introuvable.
    ValueError
        Si une colonne obligatoire manque, si une date est invalide,
        si un SKU est vide ou inconnu, si une quantité est manquante, négative ou non numérique,
        ou si des lignes sont dupliquées.
    """
    import os

    if not os.path.exists(ventes_path):
        raise FileNotFoundError(f"Fichier introuvable : {ventes_path}")

    # Lecture directe avec pandas (read_excel() ne supporte pas encore le type 'ventes').
    df = pd.read_excel(ventes_path)
    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]

    colonnes_attendues = ["date", "sku", "quantite_vendue"]
    manquantes = [c for c in colonnes_attendues if c not in df.columns]
    if manquantes:
        raise ValueError(
            f"ventes.xlsx : colonnes manquantes {manquantes}. "
            f"Attendu {colonnes_attendues}, trouve {list(df.columns)}."
        )

    # Supprimer lignes entièrement vides et colonnes fantômes
    df = df.dropna(how="all")
    df = df.loc[:, ~df.columns.str.startswith("unnamed")]

    # --- Validation des dates ---
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    dates_invalides = df["date"].isna()
    if dates_invalides.any():
        lignes = df.loc[dates_invalides, "sku"].astype(str).tolist()
        raise ValueError(
            f"ventes.xlsx : dates invalides pour les lignes SKU {lignes}."
        )

    # --- Validation des SKU ---
    df["sku"] = df["sku"].astype(str).str.strip()
    skus_vides = df["sku"].isna() | (df["sku"] == "")
    if skus_vides.any():
        raise ValueError("ventes.xlsx : SKU vide détecté.")

    # --- Validation des SKU contre produits.xlsx ---
    if produits_path is None:
        ventes_dir = os.path.dirname(os.path.abspath(ventes_path))
        produits_path = os.path.join(ventes_dir, "produits.xlsx")

    if not os.path.exists(produits_path):
        raise FileNotFoundError(
            f"Fichier de référence introuvable : {produits_path}. "
            "Impossible de valider les SKU des ventes. "
            "Passez produits_path explicitement si le fichier n'est pas à côté du fichier de ventes."
        )
    produits = read_excel(produits_path, type_fichier="produits")
    skus_valides = set(produits["sku"].astype(str).str.strip())
    skus_inconnus = set(df["sku"]) - skus_valides
    if skus_inconnus:
        raise ValueError(
            f"ventes.xlsx : SKU inconnus dans produits.xlsx : {sorted(skus_inconnus)}."
        )

    # --- Validation des quantités ---
    # Détecter les cellules vides (NaN avant toute conversion).
    quantites_vides = df["quantite_vendue"].isna()
    if quantites_vides.any():
        lignes = df.loc[quantites_vides, "sku"].astype(str).tolist()
        raise ValueError(
            f"ventes.xlsx : quantités manquantes (cellules vides) pour les lignes SKU {lignes}."
        )

    # Conversion numérique.
    quantite_originale = df["quantite_vendue"].copy()
    df["quantite_vendue"] = pd.to_numeric(df["quantite_vendue"], errors="coerce")

    # Détecter les valeurs non numériques (étaient non-vides, sont devenues NaN après conversion).
    quantites_non_numeriques = df["quantite_vendue"].isna() & quantite_originale.notna()
    if quantites_non_numeriques.any():
        lignes = df.loc[quantites_non_numeriques, "sku"].astype(str).tolist()
        raise ValueError(
            f"ventes.xlsx : quantités non numériques pour les lignes SKU {lignes}."
        )

    quantites_negatives = df["quantite_vendue"] < 0
    if quantites_negatives.any():
        lignes = df.loc[quantites_negatives, "sku"].astype(str).tolist()
        raise ValueError(
            f"ventes.xlsx : quantités négatives pour les lignes SKU {lignes}."
        )

    # --- Détection des lignes dupliquées (même date + même sku) ---
    doublons = df.duplicated(subset=["date", "sku"], keep=False)
    if doublons.any():
        lignes = df.loc[doublons, ["date", "sku", "quantite_vendue"]].to_string(index=False)
        raise ValueError(
            f"ventes.xlsx : lignes dupliquées détectées (même date et même SKU).\n{lignes}"
        )

    # --- Calcul de la période ---
    semaines = _calculer_semaines_couvertes(DATE_DEBUT_VENTES, DATE_FIN_VENTES)

    # --- Regroupement par SKU ---
    regroupement = (
        df.groupby("sku", as_index=False)["quantite_vendue"]
        .sum()
        .rename(columns={"quantite_vendue": "total_vendu"})
    )

    regroupement["semaines_couvertes"] = semaines
    regroupement["moyenne_hebdomadaire"] = (
        regroupement["total_vendu"] / semaines
    ).round().astype(int)

    return regroupement[["sku", "total_vendu", "semaines_couvertes", "moyenne_hebdomadaire"]].sort_values("sku").reset_index(drop=True)


# --------------------------------------------------------------------------- #
# 6. create_order_draft()
# --------------------------------------------------------------------------- #

#: Regle metier de livraison, reprise de compare_suppliers().
#: compare_suppliers() n'est pas modifiee : sa valeur litterale 3 reste en place.
DELAI_MAX_JOURS = 3

STATUT_BROUILLON = "brouillon"
STATUT_A_VALIDER = "a_valider"


def _extraire_draft(objet, cle: str, fonction: str):
    """Lit un champ d'un dict, d'une Series pandas ou d'un enregistrement ORM."""
    try:
        valeur = objet[cle]
    except (KeyError, IndexError, TypeError):
        valeur = getattr(objet, cle, None)

    if valeur is None:
        raise ValueError(
            f"{fonction} : champ obligatoire {cle!r} absent. "
            f"Fournissez le produit et le fournisseur issus de la base "
            f"(dict, Series pandas ou enregistrement SQLAlchemy)."
        )
    return valeur


def _entier_draft(valeur, nom: str) -> int:
    """Convertit en int strict. Refuse bool, texte et valeurs decimales."""
    if isinstance(valeur, bool):
        raise TypeError(f"{nom} ne peut pas etre une valeur booleenne.")
    if isinstance(valeur, str):
        raise TypeError(f"{nom} doit etre un entier, pas une chaine de caracteres.")
    try:
        entier = int(valeur)
    except (TypeError, ValueError):
        raise TypeError(f"{nom} doit etre un entier (valeur recue : {valeur!r}).")
    if entier != valeur:
        raise TypeError(f"{nom} doit etre un entier (valeur recue : {valeur!r}).")
    return entier


def _nombre_positif_draft(valeur, nom: str) -> float:
    """Convertit en float strictement positif. Refuse bool, texte et NaN."""
    if isinstance(valeur, bool):
        raise TypeError(f"{nom} ne peut pas etre une valeur booleenne.")
    if isinstance(valeur, str):
        raise TypeError(f"{nom} doit etre un nombre, pas une chaine de caracteres.")
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        raise TypeError(f"{nom} doit etre un nombre (valeur recue : {valeur!r}).")
    if math.isnan(nombre) or math.isinf(nombre):
        raise ValueError(f"{nom} doit etre un nombre fini (valeur recue : {valeur!r}).")
    if nombre <= 0:
        raise ValueError(f"{nom} doit etre strictement positif (valeur recue : {nombre}).")
    return nombre


def create_order_draft(produit, fournisseur, quantite, budget_max=BUDGET_MAX_DEFaut) -> dict:
    """
    Prepare un brouillon de commande a partir d'un produit et d'un fournisseur reels.

    Principe
    --------
    Cette fonction ne fait AUCUN acces a la base de donnees. Elle recoit le
    produit et le fournisseur deja charges par le Backend (enregistrement
    SQLAlchemy, dict ou Series pandas) et retourne un dictionnaire pret a etre
    persiste dans la table `orders` par l'appelant.

    Identifiants
    ------------
    `product_id` et `supplier_id` sont lus sur les enregistrements fournis :

        produit.id      -> orders.product_id
        fournisseur.id  -> orders.supplier_id

    Aucun identifiant n'est fabrique, et le `sku` n'est jamais utilise comme
    `product_id`. La coherence est verifiee via `fournisseur.product_id`.
    La fonction ne peut pas prouver l'existence en base des identifiants :
    c'est au Backend de fournir des enregistrements reellement charges.

    Parametres
    ----------
    produit : dict | pandas.Series | enregistrement SQLAlchemy
        Doit porter `id` (identifiant reel en base).
    fournisseur : dict | pandas.Series | enregistrement SQLAlchemy
        Doit porter `id`, `product_id`, `unit_price` et `delivery_days`.
        Le prix et le delai sont lus ici, et non passes separement, pour que la
        commande ne puisse pas etre creee a un prix different de celui du
        fournisseur enregistre.
    quantite : int
        Quantite a commander. Entier strictement positif.
    budget_max : float | int, optionnel
        Budget maximal transmis a check_budget(). Defaut : 20000 DH.

    Retour
    ------
    dict
        product_id, supplier_id, quantity, unit_price, total_amount,
        delivery_days, status, budget_check.

        status vaut :
          - "brouillon" si le budget est respecte ;
          - "a_valider" si le budget est depasse (jamais de rejet automatique).

        budget_check est le dictionnaire renvoye par check_budget(), conserve
        tel quel.

    Leves
    -----
    ValueError : champ manquant, identifiant <= 0, fournisseur non rattache au
        produit, quantite <= 0, delai > 3 jours, budget_max invalide.
    TypeError : valeur booleenne, textuelle ou non entiere la ou un entier ou
        un nombre est attendu.
    """
    # --- identifiants reels, jamais fabriques
    product_id = _entier_draft(
        _extraire_draft(produit, "id", "create_order_draft"), "product_id"
    )
    supplier_id = _entier_draft(
        _extraire_draft(fournisseur, "id", "create_order_draft"), "supplier_id"
    )
    supplier_product_id = _entier_draft(
        _extraire_draft(fournisseur, "product_id", "create_order_draft"),
        "fournisseur.product_id",
    )

    if product_id <= 0:
        raise ValueError(f"product_id doit etre strictement positif (recu : {product_id}).")
    if supplier_id <= 0:
        raise ValueError(f"supplier_id doit etre strictement positif (recu : {supplier_id}).")

    # --- coherence produit / fournisseur
    if supplier_product_id != product_id:
        raise ValueError(
            f"create_order_draft : le fournisseur {supplier_id} est rattache au "
            f"produit {supplier_product_id}, pas au produit {product_id}."
        )

    # --- quantite
    quantity = _entier_draft(quantite, "quantity")
    if quantity <= 0:
        raise ValueError(f"quantity doit etre strictement positive (recu : {quantity}).")

    # --- prix et delai, lus sur le fournisseur
    unit_price = _nombre_positif_draft(
        _extraire_draft(fournisseur, "unit_price", "create_order_draft"), "unit_price"
    )
    delivery_days = _entier_draft(
        _extraire_draft(fournisseur, "delivery_days", "create_order_draft"),
        "delivery_days",
    )
    if delivery_days < 0:
        raise ValueError(f"delivery_days doit etre >= 0 (recu : {delivery_days}).")
    if delivery_days > DELAI_MAX_JOURS:
        raise ValueError(
            f"delivery_days={delivery_days} depasse le delai maximal de "
            f"{DELAI_MAX_JOURS} jours."
        )

    # --- montant et controle budgetaire
    total_amount = quantity * unit_price
    budget_check = check_budget(total_amount, budget_max)

    # Un depassement n'annule pas la commande : il la place en attente de validation.
    status = STATUT_BROUILLON if not budget_check["validation_requise"] else STATUT_A_VALIDER

    return {
        "product_id": product_id,
        "supplier_id": supplier_id,
        "quantity": quantity,
        "unit_price": unit_price,
        "total_amount": total_amount,
        "delivery_days": delivery_days,
        "status": status,
        "budget_check": budget_check,
    }
