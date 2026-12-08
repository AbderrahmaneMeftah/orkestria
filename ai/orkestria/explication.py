"""Explain the proposals to the manager in his language.

Gemini only WRITES the text. Every number comes from calculs.py and is given
to Gemini; it is told never to compute or invent numbers.
"""

import json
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
- Cite d'abord les produits dont priorite = "urgent" (s'il n'y en a aucun,
  n'emploie pas le mot urgent), puis le choix des fournisseurs et pourquoi
  (le champ "pourquoi" explique la raison; reformule-la dans la langue demandée).
- N'affiche jamais de codes techniques (identifiants, noms de champs).
- Parle au gérant directement, poliment, sans formule d'accueil.
- Dis si le budget est dépassé et quels produits on peut reporter.
- Termine en rappelant que rien n'est commandé sans la validation du gérant.
- Texte simple, sans markdown, sans titres."""

RAISONS_FR = {
    "moins_cher": "le moins cher et livré à temps",
    "plus_rapide_evite_rupture": "plus rapide: le moins cher livrerait après la rupture",
    "seul_fournisseur": "seul fournisseur disponible",
    "plus_rapide_rupture_inevitable": "le plus rapide, mais la rupture arrive avant la livraison",
}


def _resume(intent: dict, propositions: list[dict], budget: dict) -> dict:
    """Small JSON sent to Gemini (no need to send everything)."""
    return {
        "horizon_jours": intent.get("horizon_jours"),
        "propositions": [
            {k: p[k] for k in ("produit", "priorite", "couverture_jours", "qte", "unite",
                               "fournisseur", "prix_unitaire", "delai_jours", "total")}
            | {"pourquoi": RAISONS_FR[p["raison_choix"]]}
            | {"autres_fournisseurs": [
                {k: o[k] for k in ("fournisseur", "prix_unitaire", "delai_jours", "rupture_avant_livraison")}
                for o in p["alternatives"] if o["fournisseur"] != p["fournisseur"]]}
            for p in propositions
        ],
        "budget": budget,
        "produits_a_reporter": [p["produit"] for p in propositions
                                if p["produit_id"] in budget.get("a_reporter", [])],
    }


def _fallback(intent: dict, propositions: list[dict], budget: dict) -> str:
    """Template text when Gemini is not available (French)."""
    if not propositions:
        return ("Aucun achat nécessaire sur cet horizon: le stock couvre les besoins. "
                "Rien n'est commandé sans votre validation.")
    parts = [f"Plan d'achat sur {intent.get('horizon_jours')} jours: {len(propositions)} produit(s) "
             f"à commander pour un total de {budget['total']:,.2f} DH."]
    urgents = [p["produit"] for p in propositions if p["priorite"] == "urgent"]
    if urgents:
        parts.append("Urgent: " + ", ".join(urgents) + ".")
    for p in propositions:
        parts.append(f"{p['produit']}: {p['qte']} {p['unite']} chez {p['fournisseur']} "
                     f"({RAISONS_FR[p['raison_choix']]}).")
    if budget.get("depasse"):
        reporter = [p["produit"] for p in propositions if p["produit_id"] in budget["a_reporter"]]
        parts.append(f"Budget dépassé de {budget['depassement']:,.2f} DH; on peut reporter: "
                     + ", ".join(reporter) + ".")
    parts.append("Rien n'est commandé sans votre validation.")
    return " ".join(parts)


def expliquer(intent: dict, propositions: list[dict], budget: dict) -> tuple[str, str]:
    """Return (text, source). source = "gemini" or "fallback"."""
    if propositions and not config.offline():
        langue = LANGUES.get(intent.get("langue", "fr"), "français")
        contenu = (f"Langue de la réponse: {langue}.\nPlan:\n"
                   + json.dumps(_resume(intent, propositions, budget), ensure_ascii=False))
        try:
            return llm.generate(contenu, SYSTEM_PROMPT).strip(), "gemini"
        except Exception as e:
            print(f"Gemini explanation failed ({type(e).__name__}), using fallback.", file=sys.stderr)
    return _fallback(intent, propositions, budget), "fallback"
