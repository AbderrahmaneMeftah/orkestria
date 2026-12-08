import pandas as pd
import pytest

from orkestria.data import DataError, charger_donnees


def test_csv_par_defaut():
    produits, fournisseurs = charger_donnees()
    assert len(produits) == 9 and len(fournisseurs) == 17
    assert produits[0]["produit_id"] == "P001" and isinstance(produits[0]["stock_actuel"], int)


def test_excel(tmp_path):
    produits, fournisseurs = charger_donnees()
    pd.DataFrame(produits).to_excel(tmp_path / "produits.xlsx", index=False)
    pd.DataFrame(fournisseurs).to_excel(tmp_path / "fournisseurs.xlsx", index=False)
    p2, f2 = charger_donnees(tmp_path)
    assert p2 == produits and f2 == fournisseurs


def test_colonne_manquante(tmp_path):
    (tmp_path / "produits.csv").write_text("produit_id,produit\nP1,X\n", encoding="utf-8")
    (tmp_path / "fournisseurs.csv").write_text("produit_id\n", encoding="utf-8")
    with pytest.raises(DataError):
        charger_donnees(tmp_path)
