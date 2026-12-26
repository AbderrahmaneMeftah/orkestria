"""Builds the version 2 demo files (all fake data) in this folder:

  ventes.xlsx               8 weeks of sales per product. The last 4 weeks average exactly the
                            avg_weekly_sales of produits.xlsx, so the plan keeps the same numbers.
  produits_incomplets.xlsx  a dirty file (empty cell, text in a number, duplicates) for the import demo
  whatsapp_fournisseurs.txt a WhatsApp export with supplier prices
  devis_hygiene_plus.pdf    a PDF quote
  photo_prix.png            a price list as a picture (to read with Gemini)

Run: python tools/data/demo/make_v2_files.py   (needs openpyxl; the PDF and picture need reportlab and pillow)
"""
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
WEEKS = [f"2026-S{w}" for w in range(44, 52)]
# Change per step, in % of the weekly sales: rising and falling products, the others are stable.
STEPS = {"DA-001": 6, "DA-009": 5, "DA-030": 4, "DA-029": -6, "DA-026": -5}


def rows(name):
    ws = openpyxl.load_workbook(HERE / name).active
    return list(ws.iter_rows(values_only=True))[1:]


def ventes():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "ventes"
    ws.append(["sku", "week", "quantity"])
    for i, (sku, _name, _stock, _safety, weekly) in enumerate(rows("produits.xlsx")):
        k = round(weekly * STEPS.get(sku, 0) / 100)
        n = 1 if weekly >= 20 else 0            # small noise that cancels out
        s = 1 if i % 2 else -1
        q = [weekly - 3 * k + s * n, weekly - 2 * k - s * n, weekly - 2 * k + s * n, weekly - 2 * k - s * n,
             weekly - 2 * k + s * n, weekly - k - s * n, weekly + k - s * n, weekly + 2 * k + s * n]
        assert sum(q[-4:]) == 4 * weekly, sku
        for w, v in zip(WEEKS, q):
            ws.append([sku, w, v])
    wb.save(HERE / "ventes.xlsx")


def incomplets():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "produits"
    for r in [
        ["sku", "name", "current_stock", "safety_stock", "avg_weekly_sales"],
        ["DA-005", "Farine de blé T55 25kg", None, 20, 55],            # stock missing: old value kept
        ["DA-011", "Concentré de tomate 400g (x24)", "?", 40, 50],     # not a number
        ["DA-012", "Lentilles 1kg (x10)", 45, 15, 22],
        ["DA-012", "Lentilles 1kg (x10)", 45, 15, 22],                 # same line twice
        ["DA-031", "Huile de table Lessieur 5 L", 0, 0, 0],            # same product, other reference
        [None, "Vinaigre blanc 1L", 30, 10, 12],                       # no reference
    ]:
        ws.append(r)
    wb.save(HERE / "produits_incomplets.xlsx")


WHATSAPP = """25/12/2026, 18:42 - Souss Grossiste: Salam Fatima, zit Lesieur 5L wllat b 76,50 dh, livraison 5 jours
25/12/2026, 19:05 - Distri Atlas: Bonjour, sucre en morceaux 1kg (x20) 139 dh
25/12/2026, 19:05 - Distri Atlas: Livraison 2 jours
25/12/2026, 19:20 - Fatima: Merci, je regarde
25/12/2026, 20:11 - Fès Agro: Farine T55 25kg 175 dh, 2 iyam
"""

PRIX = ["Détergent poudre 5kg : 94,00 DH", "Eau de Javel 5L : 27,50 DH", "Papier toilette (x24) : 72,00 DH"]


def pdf():
    from reportlab.lib.pagesizes import A5
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(str(HERE / "devis_hygiene_plus.pdf"), pagesize=A5)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(40, 540, "Devis (exemple fictif)")
    c.setFont("Helvetica", 11)
    y = 505
    for line in ["Hygiène Plus Tanger: Devis pour Atlas Distribution"] + PRIX + ["Livraison sous 2 jours"]:
        c.drawString(40, y, line)
        y -= 24
    c.save()


def photo():
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (1000, 700), "#f3ecd9")
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype("DejaVuSans-Oblique.ttf", 40)
    except OSError:
        f = ImageFont.load_default(40)
    for y in range(110, 700, 85):
        d.line([(0, y), (1000, y)], fill="#c9d6e8", width=2)
    for i, line in enumerate(["Sebou Négoce Kénitra", "Lait UHT 1L (x6)      38,50 dh", "Riz long grain 5kg    61 dh",
                              "Beurre doux 250g    302 dh", "livraison 1 jour"]):
        d.text((60 + 4 * i, 50 + 85 * i), line, fill="#1c2f6b", font=f)
    im.rotate(-1.5, fillcolor="#d8cfb8").save(HERE / "photo_prix.png")


if __name__ == "__main__":
    ventes()
    incomplets()
    (HERE / "whatsapp_fournisseurs.txt").write_text(WHATSAPP, encoding="utf-8")
    for f in (pdf, photo):
        try:
            f()
        except ImportError as e:
            print(f"{f.__name__} skipped: {e}")
