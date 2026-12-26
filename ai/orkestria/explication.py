"""Explain the proposals to the manager in his language.

Gemini only WRITES the text. Every number comes from calculs.py and is given
to Gemini; it is told never to compute or invent numbers.
"""

import json
import re
import sys

from . import config, llm

LANGUES = {
    "fr": "français",
    "darija": ("darija marocaine écrite UNIQUEMENT en lettres latines et chiffres "
               "(3, 7, 9), jamais de lettres arabes; ex: 'khassna nchriw 100 paquet dyal sucre'"),
    "ar": "arabe standard",
    "en": "English",
}

SYSTEM_PROMPT = """Tu es l'assistant OrkestrIA pour un gérant de distribution au Maroc.
Tu reçois un plan d'achat DÉJÀ CALCULÉ (JSON). Écris une explication courte
(80 à 140 mots) pour le gérant.
Règles:
- Utilise UNIQUEMENT les chiffres du JSON. Ne calcule rien, n'invente rien.
- Recopie les montants exactement comme dans le JSON (ex: "67 453 DH").
- Cite d'abord les produits dont priorite = "urgent" (s'il n'y en a aucun,
  n'emploie pas le mot urgent), puis le choix des fournisseurs et pourquoi
  (le champ "pourquoi" explique la raison; reformule-la dans la langue demandée).
- N'affiche jamais de codes techniques (identifiants, noms de champs).
- Parle au gérant directement, poliment. Ne commence JAMAIS par une salutation
  (pas de "Bonjour", "Salam", "Salut"): commence directement par le plan.
- Ne répète pas la même phrase pour chaque produit: regroupe les produits qui ont
  la même raison dans une seule phrase (ex: "Huile, sucre et lait: le moins cher, livré à temps").
- Dis si le budget est dépassé et quels produits on peut reporter.
- Si "tresorerie" est présente et insuffisante, dis-le clairement.
- Si "notes_du_gerant" est présent, tiens-en compte dans le ton et les rappels,
  mais ne change aucun chiffre.
- Termine en rappelant que rien n'est commandé sans la validation du gérant.
- Texte simple, sans markdown, sans titres."""

RAISONS_FR = {
    "moins_cher": "le moins cher et livré à temps",
    "plus_rapide_evite_rupture": "plus rapide: le moins cher livrerait après la rupture",
    "seul_fournisseur": "seul fournisseur disponible",
    "prefere_par_le_gerant": "le fournisseur que le gérant choisit d'habitude pour ce produit (règle apprise et acceptée)",
    "fournisseur_prioritaire": "fournisseur prioritaire, à un prix proche du moins cher",
    "delai_max_respecte": "le moins cher parmi ceux qui respectent le délai maximal du gérant",
    "plus_rapide_rupture_inevitable": "le plus rapide, mais la rupture arrive avant la livraison",
}

GROUPES_FR = {
    "moins_cher": "Fournisseur le moins cher, livré à temps",
    "plus_rapide_evite_rupture": "Fournisseur plus rapide pour éviter la rupture",
    "seul_fournisseur": "Seul fournisseur disponible",
    "prefere_par_le_gerant": "Fournisseur que vous choisissez d'habitude (appris)",
    "fournisseur_prioritaire": "Fournisseur prioritaire, prix proche du moins cher",
    "delai_max_respecte": "Fournisseur retenu pour respecter votre délai maximal",
    "plus_rapide_rupture_inevitable": "Fournisseur le plus rapide, rupture quand même probable",
}


def _prix(x: float) -> str:
    """82,50 DH (unit price, French format)."""
    return f"{x:,.2f}".replace(",", " ").replace(".", ",") + " DH"


def _resume(intent: dict, propositions: list[dict], budget: dict, notes: list[str] | None = None) -> dict:
    """Small JSON sent to Gemini (no need to send everything).
    Amounts are sent already written in French ("67 453 DH"), so Gemini copies
    them as they are and never writes 67453.0."""
    budget_txt = {
        "total": _dh(budget["total"]),
        "budget_max": None if budget.get("budget_max") is None else _dh(budget["budget_max"]),
        "depasse": budget.get("depasse", False),
        "depassement": _dh(budget.get("depassement") or 0),
    }
    t = budget.get("tresorerie")
    if t:
        budget_txt["tresorerie"] = {"disponible": _dh(t["disponible"]), "apres_plan_ttc": _dh(t["apres_plan"]),
                                    "insuffisante": t["insuffisante"]}
    return {
        **({"notes_du_gerant": notes} if notes else {}),
        "horizon_jours": intent.get("horizon_jours"),
        "propositions": [
            {k: p[k] for k in ("produit", "priorite", "couverture_jours", "qte", "unite",
                               "fournisseur", "delai_jours")}
            | {"prix_unitaire": _prix(p["prix_unitaire"]), "total": _dh(p["total"])}
            | {"pourquoi": RAISONS_FR[p["raison_choix"]]}
            | {"autres_fournisseurs": [
                {"fournisseur": o["fournisseur"], "prix_unitaire": _prix(o["prix_unitaire"]),
                 "delai_jours": o["delai_jours"], "rupture_avant_livraison": o["rupture_avant_livraison"]}
                for o in p["alternatives"] if o["fournisseur"] != p["fournisseur"]]}
            for p in propositions
        ],
        "budget": budget_txt,
        "produits_a_reporter": [p["produit"] for p in propositions
                                if p["produit_id"] in budget.get("a_reporter", [])],
    }


def _dh(x: float) -> str:
    """36 821 DH (French format, no decimals)."""
    return f"{x:,.0f}".replace(",", " ") + " DH"


def _fallback(intent: dict, propositions: list[dict], budget: dict) -> str:
    """Template text when Gemini is not available (French). Products with the
    same reason are grouped in one sentence, so the text stays short."""
    if not propositions:
        return ("Aucun achat nécessaire sur cet horizon: le stock couvre les besoins. "
                "Rien n'est commandé sans votre validation.")
    parts = [f"Plan d'achat sur {intent.get('horizon_jours')} jours: {len(propositions)} produit(s) "
             f"à commander pour un total de {_dh(budget['total'])}."]
    urgents = [p for p in propositions if p["priorite"] == "urgent"]
    if urgents:
        parts.append("Urgent: " + ", ".join(f"{p['produit']} ({p['qte']} chez {p['fournisseur']})"
                                             for p in urgents) + ".")
    par_raison: dict[str, list[str]] = {}
    for p in propositions:
        par_raison.setdefault(p["raison_choix"], []).append(p["produit"])
    for raison, produits in par_raison.items():
        parts.append(f"{GROUPES_FR[raison]}: " + ", ".join(produits) + ".")
    if budget.get("depasse"):
        reporter = [p["produit"] for p in propositions if p["produit_id"] in budget["a_reporter"]]
        parts.append(f"Budget dépassé de {_dh(budget['depassement'])}; on peut reporter: "
                     + ", ".join(reporter) + ".")
    t = budget.get("tresorerie")
    if t and t["insuffisante"]:
        parts.append(f"Trésorerie insuffisante: il manquerait {_dh(-t['apres_plan'])} pour payer tout le plan TTC.")
    parts.append("Rien n'est commandé sans votre validation.")
    return " ".join(parts)


def _sans_salutation(texte: str) -> str:
    """Gemini sometimes still starts with "Bonjour." on its own line: remove it."""
    texte = texte.strip()
    reste = re.sub(r"^(bonjour|salam|salut|hello)\b[^.!,\n]{0,40}[.!,]?\s*", "", texte, flags=re.IGNORECASE).strip()
    return reste[:1].upper() + reste[1:] if reste else texte


def expliquer(intent: dict, propositions: list[dict], budget: dict,
              notes: list[str] | None = None) -> tuple[str, str]:
    """Return (text, source). source = "gemini" or "fallback"."""
    if propositions and not config.offline():
        langue = LANGUES.get(intent.get("langue", "fr"), "français")
        contenu = (f"Langue de la réponse: {langue}.\nPlan:\n"
                   + json.dumps(_resume(intent, propositions, budget, notes), ensure_ascii=False))
        try:
            return _sans_salutation(llm.generate(contenu, SYSTEM_PROMPT)), "gemini"
        except Exception as e:
            print(f"Gemini explanation failed ({type(e).__name__}), using fallback.", file=sys.stderr)
    return _fallback(intent, propositions, budget), "fallback"
