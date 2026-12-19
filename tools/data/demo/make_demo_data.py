"""Builds produits.xlsx + fournisseurs.xlsx of this folder (30 products of a Moroccan distributor, fake data)
and prints the purchase plan the AI will propose (7 days).

    python tools/data/demo/make_demo_data.py                     # just print the plan
    python tools/data/demo/make_demo_data.py tools/data/demo     # rewrite the 2 Excel files
"""
import sys, math, openpyxl
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'ai'))
from orkestria.calculs import analyser_besoins, controler_budget
S = {
 'A':'Distri Atlas Casablanca','S':'Souss Grossiste Agadir','K':'Sebou Négoce Kénitra',
 'F':'Fès Agro Distribution','O':'Oriental Food Oujda','H':'Hygiène Plus Tanger'}
# sku, name, stock, safety, weekly, offers[(sup, price, days, prio)]
P = [
 ('DA-001','Huile de table Lesieur 5L',40,60,120,[('A',82.5,2,1),('S',78,5,0),('K',80,3,0)]),
 ('DA-002','Huile d\'olive extra vierge 1L',55,20,35,[('F',64,3,1),('S',61,5,0)]),
 ('DA-003','Sucre en morceaux 1kg (x20)',70,40,110,[('A',142,2,1),('K',138,4,0)]),
 ('DA-004','Sucre granulé 25kg',35,15,40,[('A',245,2,0),('S',236,5,1),('O',240,4,0)]),
 ('DA-005','Farine de blé T55 25kg',28,20,55,[('F',178,2,1),('K',172,4,0)]),
 ('DA-006','Semoule fine 5kg',90,30,45,[('F',41,2,0),('S',39.5,5,1)]),
 ('DA-007','Thé vert gunpowder 200g (x24)',140,40,60,[('A',265,2,1),('O',255,6,0)]),
 ('DA-008','Café moulu 250g (x12)',60,20,25,[('A',198,3,0),('K',189,4,1)]),
 ('DA-009','Lait UHT demi-écrémé 1L (x6)',150,80,210,[('K',39,1,1),('A',37.8,3,0)]),
 ('DA-010','Eau minérale 1,5L (x6)',380,150,420,[('A',21,1,1),('O',19.5,4,0)]),
 ('DA-011','Concentré de tomate 400g (x24)',150,40,50,[('S',168,4,1),('A',175,2,0)]),
 ('DA-012','Lentilles 1kg (x10)',45,15,22,[('F',118,3,1),('O',112,5,0)]),
 ('DA-013','Pois chiches 1kg (x10)',40,15,18,[('F',104,3,0),('O',99,5,1)]),
 ('DA-014','Riz long grain 5kg',75,25,30,[('K',62,3,1),('A',65,2,0)]),
 ('DA-015','Pâtes spaghetti 500g (x20)',95,30,40,[('A',86,2,1),('F',83,4,0)]),
 ('DA-016','Sardines à l\'huile 125g (x50)',60,25,28,[('S',212,3,1),('A',219,2,0)]),
 ('DA-017','Beurre doux 250g (x20)',30,20,46,[('K',305,1,1),('A',298,3,0)]),
 ('DA-018','Fromage fondu en portions (x48)',50,20,30,[('K',142,2,1),('A',146,2,0)]),
 ('DA-019','Margarine 500g (x24)',70,20,22,[('A',196,2,0),('S',189,5,1)]),
 ('DA-020','Levure boulangère 500g (x20)',80,20,15,[('F',158,2,1),('A',162,2,0)]),
 ('DA-021','Détergent poudre 5kg',25,30,65,[('H',96,2,1),('A',92,4,0)]),
 ('DA-022','Eau de Javel 5L',60,25,35,[('H',28,2,1),('O',26.5,5,0)]),
 ('DA-023','Liquide vaisselle 1L (x12)',85,25,30,[('H',118,2,1),('A',121,3,0)]),
 ('DA-024','Savon de ménage 300g (x48)',120,30,25,[('H',172,3,0),('S',165,5,1)]),
 ('DA-025','Papier toilette (x24 rouleaux)',55,30,60,[('H',74,2,1),('K',71,3,0)]),
 ('DA-026','Couches bébé taille 4 (x50)',40,15,18,[('H',139,3,1),('A',144,2,0)]),
 ('DA-027','Shampooing 400ml (x12)',65,15,14,[('H',168,3,1),('A',175,2,0)]),
 ('DA-028','Dentifrice 75ml (x24)',90,20,16,[('H',156,3,0),('A',151,4,1)]),
 ('DA-029','Biscuits secs 70g (x48)',100,40,85,[('A',78,2,1),('F',75,4,0)]),
 ('DA-030','Jus d\'orange 1L (x6)',70,30,58,[('K',54,2,1),('A',56,2,0)]),
]
produits=[dict(produit_id=s,produit=n,categorie='',unite='unité',stock_actuel=st,commandes_en_cours=0,ventes_30j=w*30/7,stock_securite=sf) for s,n,st,sf,w,_ in P]
fourn=[dict(produit_id=s,fournisseur=S[k],prix_unitaire=pr,delai_jours=d) for s,*_,o in P for k,pr,d,_p in o]
props=analyser_besoins(produits,fourn,7)
b=controler_budget(props,None)
for p in props: print(p['produit_id'],p['priorite'],p['couverture_jours'],p['qte'],p['fournisseur'],p['delai_jours'],p['total'],p['raison_choix'])
print(len(props),'props', sum(p['priorite']=='urgent' for p in props),'urgent', b['total'])
if len(sys.argv)>1:
  out=sys.argv[1]
  wb=openpyxl.Workbook(); ws=wb.active; ws.title='produits'; ws.append(['sku','name','current_stock','safety_stock','avg_weekly_sales'])
  for s,n,st,sf,w,_ in P: ws.append([s,n,st,sf,w])
  wb.save(out+'/produits.xlsx')
  wb=openpyxl.Workbook(); ws=wb.active; ws.title='fournisseurs'; ws.append(['sku','name','unit_price','delivery_days','is_priority'])
  for s,*_,o in P:
    for k,pr,d,pp in o: ws.append([s,S[k],pr,d,bool(pp)])
  wb.save(out+'/fournisseurs.xlsx')
