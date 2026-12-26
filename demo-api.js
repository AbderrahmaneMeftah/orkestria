/*
 * OrkestrIA, version web de démonstration.
 * Pas de serveur : les routes de l'API sont calculées dans le navigateur, avec les
 * données de démonstration et les mêmes règles que ai/orkestria/calculs.py.
 * Gemini n'est pas appelé ici (aucune clé dans une page publique) : la demande est
 * lue par les règles de secours de l'application (ai/orkestria/intent.py).
 */
(function () {
  'use strict';
  var BASE = 'https://demo.orkestria';
  var SEED = {"products":[{"id":1,"sku":"DA-001","name":"Huile de table Lesieur 5L","current_stock":40,"safety_stock":60,"avg_weekly_sales":120.0,"status":"alerte"},{"id":2,"sku":"DA-002","name":"Huile d'olive extra vierge 1L","current_stock":55,"safety_stock":20,"avg_weekly_sales":35.0,"status":"ok"},{"id":3,"sku":"DA-003","name":"Sucre en morceaux 1kg (x20)","current_stock":70,"safety_stock":40,"avg_weekly_sales":110.0,"status":"ok"},{"id":4,"sku":"DA-004","name":"Sucre granulé 25kg","current_stock":35,"safety_stock":15,"avg_weekly_sales":40.0,"status":"ok"},{"id":5,"sku":"DA-005","name":"Farine de blé T55 25kg","current_stock":28,"safety_stock":20,"avg_weekly_sales":55.0,"status":"ok"},{"id":6,"sku":"DA-006","name":"Semoule fine 5kg","current_stock":90,"safety_stock":30,"avg_weekly_sales":45.0,"status":"ok"},{"id":7,"sku":"DA-007","name":"Thé vert gunpowder 200g (x24)","current_stock":140,"safety_stock":40,"avg_weekly_sales":60.0,"status":"ok"},{"id":8,"sku":"DA-008","name":"Café moulu 250g (x12)","current_stock":60,"safety_stock":20,"avg_weekly_sales":25.0,"status":"ok"},{"id":9,"sku":"DA-009","name":"Lait UHT demi-écrémé 1L (x6)","current_stock":150,"safety_stock":80,"avg_weekly_sales":210.0,"status":"ok"},{"id":10,"sku":"DA-010","name":"Eau minérale 1,5L (x6)","current_stock":380,"safety_stock":150,"avg_weekly_sales":420.0,"status":"ok"},{"id":11,"sku":"DA-011","name":"Concentré de tomate 400g (x24)","current_stock":150,"safety_stock":40,"avg_weekly_sales":50.0,"status":"ok"},{"id":12,"sku":"DA-012","name":"Lentilles 1kg (x10)","current_stock":45,"safety_stock":15,"avg_weekly_sales":22.0,"status":"ok"},{"id":13,"sku":"DA-013","name":"Pois chiches 1kg (x10)","current_stock":40,"safety_stock":15,"avg_weekly_sales":18.0,"status":"ok"},{"id":14,"sku":"DA-014","name":"Riz long grain 5kg","current_stock":75,"safety_stock":25,"avg_weekly_sales":30.0,"status":"ok"},{"id":15,"sku":"DA-015","name":"Pâtes spaghetti 500g (x20)","current_stock":95,"safety_stock":30,"avg_weekly_sales":40.0,"status":"ok"},{"id":16,"sku":"DA-016","name":"Sardines à l'huile 125g (x50)","current_stock":60,"safety_stock":25,"avg_weekly_sales":28.0,"status":"ok"},{"id":17,"sku":"DA-017","name":"Beurre doux 250g (x20)","current_stock":30,"safety_stock":20,"avg_weekly_sales":46.0,"status":"ok"},{"id":18,"sku":"DA-018","name":"Fromage fondu en portions (x48)","current_stock":50,"safety_stock":20,"avg_weekly_sales":30.0,"status":"ok"},{"id":19,"sku":"DA-019","name":"Margarine 500g (x24)","current_stock":70,"safety_stock":20,"avg_weekly_sales":22.0,"status":"ok"},{"id":20,"sku":"DA-020","name":"Levure boulangère 500g (x20)","current_stock":80,"safety_stock":20,"avg_weekly_sales":15.0,"status":"ok"},{"id":21,"sku":"DA-021","name":"Détergent poudre 5kg","current_stock":25,"safety_stock":30,"avg_weekly_sales":65.0,"status":"alerte"},{"id":22,"sku":"DA-022","name":"Eau de Javel 5L","current_stock":60,"safety_stock":25,"avg_weekly_sales":35.0,"status":"ok"},{"id":23,"sku":"DA-023","name":"Liquide vaisselle 1L (x12)","current_stock":85,"safety_stock":25,"avg_weekly_sales":30.0,"status":"ok"},{"id":24,"sku":"DA-024","name":"Savon de ménage 300g (x48)","current_stock":120,"safety_stock":30,"avg_weekly_sales":25.0,"status":"ok"},{"id":25,"sku":"DA-025","name":"Papier toilette (x24 rouleaux)","current_stock":55,"safety_stock":30,"avg_weekly_sales":60.0,"status":"ok"},{"id":26,"sku":"DA-026","name":"Couches bébé taille 4 (x50)","current_stock":40,"safety_stock":15,"avg_weekly_sales":18.0,"status":"ok"},{"id":27,"sku":"DA-027","name":"Shampooing 400ml (x12)","current_stock":65,"safety_stock":15,"avg_weekly_sales":14.0,"status":"ok"},{"id":28,"sku":"DA-028","name":"Dentifrice 75ml (x24)","current_stock":90,"safety_stock":20,"avg_weekly_sales":16.0,"status":"ok"},{"id":29,"sku":"DA-029","name":"Biscuits secs 70g (x48)","current_stock":100,"safety_stock":40,"avg_weekly_sales":85.0,"status":"ok"},{"id":30,"sku":"DA-030","name":"Jus d'orange 1L (x6)","current_stock":70,"safety_stock":30,"avg_weekly_sales":58.0,"status":"ok"}],"suppliers":[{"id":1,"name":"Distri Atlas Casablanca","product_id":1,"product_sku":"DA-001","product_name":"Huile de table Lesieur 5L","unit_price":82.5,"delivery_days":2,"is_priority":true},{"id":6,"name":"Distri Atlas Casablanca","product_id":3,"product_sku":"DA-003","product_name":"Sucre en morceaux 1kg (x20)","unit_price":142.0,"delivery_days":2,"is_priority":true},{"id":8,"name":"Distri Atlas Casablanca","product_id":4,"product_sku":"DA-004","product_name":"Sucre granulé 25kg","unit_price":245.0,"delivery_days":2,"is_priority":false},{"id":15,"name":"Distri Atlas Casablanca","product_id":7,"product_sku":"DA-007","product_name":"Thé vert gunpowder 200g (x24)","unit_price":265.0,"delivery_days":2,"is_priority":true},{"id":17,"name":"Distri Atlas Casablanca","product_id":8,"product_sku":"DA-008","product_name":"Café moulu 250g (x12)","unit_price":198.0,"delivery_days":3,"is_priority":false},{"id":20,"name":"Distri Atlas Casablanca","product_id":9,"product_sku":"DA-009","product_name":"Lait UHT demi-écrémé 1L (x6)","unit_price":37.8,"delivery_days":3,"is_priority":false},{"id":21,"name":"Distri Atlas Casablanca","product_id":10,"product_sku":"DA-010","product_name":"Eau minérale 1,5L (x6)","unit_price":21.0,"delivery_days":1,"is_priority":true},{"id":24,"name":"Distri Atlas Casablanca","product_id":11,"product_sku":"DA-011","product_name":"Concentré de tomate 400g (x24)","unit_price":175.0,"delivery_days":2,"is_priority":false},{"id":30,"name":"Distri Atlas Casablanca","product_id":14,"product_sku":"DA-014","product_name":"Riz long grain 5kg","unit_price":65.0,"delivery_days":2,"is_priority":false},{"id":31,"name":"Distri Atlas Casablanca","product_id":15,"product_sku":"DA-015","product_name":"Pâtes spaghetti 500g (x20)","unit_price":86.0,"delivery_days":2,"is_priority":true},{"id":34,"name":"Distri Atlas Casablanca","product_id":16,"product_sku":"DA-016","product_name":"Sardines à l'huile 125g (x50)","unit_price":219.0,"delivery_days":2,"is_priority":false},{"id":36,"name":"Distri Atlas Casablanca","product_id":17,"product_sku":"DA-017","product_name":"Beurre doux 250g (x20)","unit_price":298.0,"delivery_days":3,"is_priority":false},{"id":38,"name":"Distri Atlas Casablanca","product_id":18,"product_sku":"DA-018","product_name":"Fromage fondu en portions (x48)","unit_price":146.0,"delivery_days":2,"is_priority":false},{"id":39,"name":"Distri Atlas Casablanca","product_id":19,"product_sku":"DA-019","product_name":"Margarine 500g (x24)","unit_price":196.0,"delivery_days":2,"is_priority":false},{"id":42,"name":"Distri Atlas Casablanca","product_id":20,"product_sku":"DA-020","product_name":"Levure boulangère 500g (x20)","unit_price":162.0,"delivery_days":2,"is_priority":false},{"id":44,"name":"Distri Atlas Casablanca","product_id":21,"product_sku":"DA-021","product_name":"Détergent poudre 5kg","unit_price":92.0,"delivery_days":4,"is_priority":false},{"id":48,"name":"Distri Atlas Casablanca","product_id":23,"product_sku":"DA-023","product_name":"Liquide vaisselle 1L (x12)","unit_price":121.0,"delivery_days":3,"is_priority":false},{"id":54,"name":"Distri Atlas Casablanca","product_id":26,"product_sku":"DA-026","product_name":"Couches bébé taille 4 (x50)","unit_price":144.0,"delivery_days":2,"is_priority":false},{"id":56,"name":"Distri Atlas Casablanca","product_id":27,"product_sku":"DA-027","product_name":"Shampooing 400ml (x12)","unit_price":175.0,"delivery_days":2,"is_priority":false},{"id":58,"name":"Distri Atlas Casablanca","product_id":28,"product_sku":"DA-028","product_name":"Dentifrice 75ml (x24)","unit_price":151.0,"delivery_days":4,"is_priority":true},{"id":59,"name":"Distri Atlas Casablanca","product_id":29,"product_sku":"DA-029","product_name":"Biscuits secs 70g (x48)","unit_price":78.0,"delivery_days":2,"is_priority":true},{"id":62,"name":"Distri Atlas Casablanca","product_id":30,"product_sku":"DA-030","product_name":"Jus d'orange 1L (x6)","unit_price":56.0,"delivery_days":2,"is_priority":false},{"id":4,"name":"Fès Agro Distribution","product_id":2,"product_sku":"DA-002","product_name":"Huile d'olive extra vierge 1L","unit_price":64.0,"delivery_days":3,"is_priority":true},{"id":11,"name":"Fès Agro Distribution","product_id":5,"product_sku":"DA-005","product_name":"Farine de blé T55 25kg","unit_price":178.0,"delivery_days":2,"is_priority":true},{"id":13,"name":"Fès Agro Distribution","product_id":6,"product_sku":"DA-006","product_name":"Semoule fine 5kg","unit_price":41.0,"delivery_days":2,"is_priority":false},{"id":25,"name":"Fès Agro Distribution","product_id":12,"product_sku":"DA-012","product_name":"Lentilles 1kg (x10)","unit_price":118.0,"delivery_days":3,"is_priority":true},{"id":27,"name":"Fès Agro Distribution","product_id":13,"product_sku":"DA-013","product_name":"Pois chiches 1kg (x10)","unit_price":104.0,"delivery_days":3,"is_priority":false},{"id":32,"name":"Fès Agro Distribution","product_id":15,"product_sku":"DA-015","product_name":"Pâtes spaghetti 500g (x20)","unit_price":83.0,"delivery_days":4,"is_priority":false},{"id":41,"name":"Fès Agro Distribution","product_id":20,"product_sku":"DA-020","product_name":"Levure boulangère 500g (x20)","unit_price":158.0,"delivery_days":2,"is_priority":true},{"id":60,"name":"Fès Agro Distribution","product_id":29,"product_sku":"DA-029","product_name":"Biscuits secs 70g (x48)","unit_price":75.0,"delivery_days":4,"is_priority":false},{"id":43,"name":"Hygiène Plus Tanger","product_id":21,"product_sku":"DA-021","product_name":"Détergent poudre 5kg","unit_price":96.0,"delivery_days":2,"is_priority":true},{"id":45,"name":"Hygiène Plus Tanger","product_id":22,"product_sku":"DA-022","product_name":"Eau de Javel 5L","unit_price":28.0,"delivery_days":2,"is_priority":true},{"id":47,"name":"Hygiène Plus Tanger","product_id":23,"product_sku":"DA-023","product_name":"Liquide vaisselle 1L (x12)","unit_price":118.0,"delivery_days":2,"is_priority":true},{"id":49,"name":"Hygiène Plus Tanger","product_id":24,"product_sku":"DA-024","product_name":"Savon de ménage 300g (x48)","unit_price":172.0,"delivery_days":3,"is_priority":false},{"id":51,"name":"Hygiène Plus Tanger","product_id":25,"product_sku":"DA-025","product_name":"Papier toilette (x24 rouleaux)","unit_price":74.0,"delivery_days":2,"is_priority":true},{"id":53,"name":"Hygiène Plus Tanger","product_id":26,"product_sku":"DA-026","product_name":"Couches bébé taille 4 (x50)","unit_price":139.0,"delivery_days":3,"is_priority":true},{"id":55,"name":"Hygiène Plus Tanger","product_id":27,"product_sku":"DA-027","product_name":"Shampooing 400ml (x12)","unit_price":168.0,"delivery_days":3,"is_priority":true},{"id":57,"name":"Hygiène Plus Tanger","product_id":28,"product_sku":"DA-028","product_name":"Dentifrice 75ml (x24)","unit_price":156.0,"delivery_days":3,"is_priority":false},{"id":10,"name":"Oriental Food Oujda","product_id":4,"product_sku":"DA-004","product_name":"Sucre granulé 25kg","unit_price":240.0,"delivery_days":4,"is_priority":false},{"id":16,"name":"Oriental Food Oujda","product_id":7,"product_sku":"DA-007","product_name":"Thé vert gunpowder 200g (x24)","unit_price":255.0,"delivery_days":6,"is_priority":false},{"id":22,"name":"Oriental Food Oujda","product_id":10,"product_sku":"DA-010","product_name":"Eau minérale 1,5L (x6)","unit_price":19.5,"delivery_days":4,"is_priority":false},{"id":26,"name":"Oriental Food Oujda","product_id":12,"product_sku":"DA-012","product_name":"Lentilles 1kg (x10)","unit_price":112.0,"delivery_days":5,"is_priority":false},{"id":28,"name":"Oriental Food Oujda","product_id":13,"product_sku":"DA-013","product_name":"Pois chiches 1kg (x10)","unit_price":99.0,"delivery_days":5,"is_priority":true},{"id":46,"name":"Oriental Food Oujda","product_id":22,"product_sku":"DA-022","product_name":"Eau de Javel 5L","unit_price":26.5,"delivery_days":5,"is_priority":false},{"id":3,"name":"Sebou Négoce Kénitra","product_id":1,"product_sku":"DA-001","product_name":"Huile de table Lesieur 5L","unit_price":80.0,"delivery_days":3,"is_priority":false},{"id":7,"name":"Sebou Négoce Kénitra","product_id":3,"product_sku":"DA-003","product_name":"Sucre en morceaux 1kg (x20)","unit_price":138.0,"delivery_days":4,"is_priority":false},{"id":12,"name":"Sebou Négoce Kénitra","product_id":5,"product_sku":"DA-005","product_name":"Farine de blé T55 25kg","unit_price":172.0,"delivery_days":4,"is_priority":false},{"id":18,"name":"Sebou Négoce Kénitra","product_id":8,"product_sku":"DA-008","product_name":"Café moulu 250g (x12)","unit_price":189.0,"delivery_days":4,"is_priority":true},{"id":19,"name":"Sebou Négoce Kénitra","product_id":9,"product_sku":"DA-009","product_name":"Lait UHT demi-écrémé 1L (x6)","unit_price":39.0,"delivery_days":1,"is_priority":true},{"id":29,"name":"Sebou Négoce Kénitra","product_id":14,"product_sku":"DA-014","product_name":"Riz long grain 5kg","unit_price":62.0,"delivery_days":3,"is_priority":true},{"id":35,"name":"Sebou Négoce Kénitra","product_id":17,"product_sku":"DA-017","product_name":"Beurre doux 250g (x20)","unit_price":305.0,"delivery_days":1,"is_priority":true},{"id":37,"name":"Sebou Négoce Kénitra","product_id":18,"product_sku":"DA-018","product_name":"Fromage fondu en portions (x48)","unit_price":142.0,"delivery_days":2,"is_priority":true},{"id":52,"name":"Sebou Négoce Kénitra","product_id":25,"product_sku":"DA-025","product_name":"Papier toilette (x24 rouleaux)","unit_price":71.0,"delivery_days":3,"is_priority":false},{"id":61,"name":"Sebou Négoce Kénitra","product_id":30,"product_sku":"DA-030","product_name":"Jus d'orange 1L (x6)","unit_price":54.0,"delivery_days":2,"is_priority":true},{"id":2,"name":"Souss Grossiste Agadir","product_id":1,"product_sku":"DA-001","product_name":"Huile de table Lesieur 5L","unit_price":78.0,"delivery_days":5,"is_priority":false},{"id":5,"name":"Souss Grossiste Agadir","product_id":2,"product_sku":"DA-002","product_name":"Huile d'olive extra vierge 1L","unit_price":61.0,"delivery_days":5,"is_priority":false},{"id":9,"name":"Souss Grossiste Agadir","product_id":4,"product_sku":"DA-004","product_name":"Sucre granulé 25kg","unit_price":236.0,"delivery_days":5,"is_priority":true},{"id":14,"name":"Souss Grossiste Agadir","product_id":6,"product_sku":"DA-006","product_name":"Semoule fine 5kg","unit_price":39.5,"delivery_days":5,"is_priority":true},{"id":23,"name":"Souss Grossiste Agadir","product_id":11,"product_sku":"DA-011","product_name":"Concentré de tomate 400g (x24)","unit_price":168.0,"delivery_days":4,"is_priority":true},{"id":33,"name":"Souss Grossiste Agadir","product_id":16,"product_sku":"DA-016","product_name":"Sardines à l'huile 125g (x50)","unit_price":212.0,"delivery_days":3,"is_priority":true},{"id":40,"name":"Souss Grossiste Agadir","product_id":19,"product_sku":"DA-019","product_name":"Margarine 500g (x24)","unit_price":189.0,"delivery_days":5,"is_priority":true},{"id":50,"name":"Souss Grossiste Agadir","product_id":24,"product_sku":"DA-024","product_name":"Savon de ménage 300g (x48)","unit_price":165.0,"delivery_days":5,"is_priority":true}],"workflows":[{"id":2,"user_id":1,"objective":"Prépare le plan d'achat de la semaine 49","status":"termine","steps":[{"name":"Compréhension de la demande","status":"termine","detail":"plan_achat, 7 jours"},{"name":"Analyse des besoins","status":"termine","detail":"5 produit(s) à commander"},{"name":"Validation humaine","status":"termine","detail":"Décisions du gérant enregistrées"}],"recommendation":"Plan validé par le gérant.","anomalies":null,"thread_id":null,"created_at":"2026-12-12T16:01:46.184897","updated_at":"2026-12-12T16:01:46.184897"},{"id":1,"user_id":1,"objective":"Prépare le plan d'achat de la semaine 48","status":"termine","steps":[{"name":"Compréhension de la demande","status":"termine","detail":"plan_achat, 7 jours"},{"name":"Analyse des besoins","status":"termine","detail":"4 produit(s) à commander"},{"name":"Validation humaine","status":"termine","detail":"Décisions du gérant enregistrées"}],"recommendation":"Plan validé par le gérant.","anomalies":null,"thread_id":null,"created_at":"2026-12-05T16:01:46.180758","updated_at":"2026-12-05T16:01:46.180758"}],"orders":[{"id":1,"workflow_id":1,"product_sku":"DA-001","product_name":"Huile de table Lesieur 5L","supplier_name":"Distri Atlas Casablanca","quantity":120,"unit_price":82.5,"total_amount":9900.0,"delivery_days":2,"status":"approuve"},{"id":2,"workflow_id":1,"product_sku":"DA-009","product_name":"Lait UHT demi-écrémé 1L (x6)","supplier_name":"Sebou Négoce Kénitra","quantity":200,"unit_price":39.0,"total_amount":7800.0,"delivery_days":1,"status":"approuve"},{"id":3,"workflow_id":1,"product_sku":"DA-021","product_name":"Détergent poudre 5kg","supplier_name":"Hygiène Plus Tanger","quantity":60,"unit_price":96.0,"total_amount":5760.0,"delivery_days":2,"status":"approuve"},{"id":4,"workflow_id":1,"product_sku":"DA-014","product_name":"Riz long grain 5kg","supplier_name":"Sebou Négoce Kénitra","quantity":40,"unit_price":62.0,"total_amount":2480.0,"delivery_days":3,"status":"refuse"},{"id":5,"workflow_id":2,"product_sku":"DA-003","product_name":"Sucre en morceaux 1kg (x20)","supplier_name":"Sebou Négoce Kénitra","quantity":80,"unit_price":138.0,"total_amount":11040.0,"delivery_days":4,"status":"approuve"},{"id":6,"workflow_id":2,"product_sku":"DA-005","product_name":"Farine de blé T55 25kg","supplier_name":"Fès Agro Distribution","quantity":50,"unit_price":178.0,"total_amount":8900.0,"delivery_days":2,"status":"approuve"},{"id":7,"workflow_id":2,"product_sku":"DA-017","product_name":"Beurre doux 250g (x20)","supplier_name":"Sebou Négoce Kénitra","quantity":30,"unit_price":305.0,"total_amount":9150.0,"delivery_days":1,"status":"approuve"},{"id":8,"workflow_id":2,"product_sku":"DA-010","product_name":"Eau minérale 1,5L (x6)","supplier_name":"Distri Atlas Casablanca","quantity":250,"unit_price":21.0,"total_amount":5250.0,"delivery_days":1,"status":"approuve"},{"id":9,"workflow_id":2,"product_sku":"DA-029","product_name":"Biscuits secs 70g (x48)","supplier_name":"Fès Agro Distribution","quantity":20,"unit_price":75.0,"total_amount":1500.0,"delivery_days":4,"status":"approuve"}],"history":[{"approval_id":9,"decided_at":"2026-12-12T18:05:46.184897","decision":"modifie","validator_name":"Karim Bennani","workflow_id":2,"objective":"Prépare le plan d'achat de la semaine 49","order_id":9,"product_name":"Biscuits secs 70g (x48)","supplier_name":"Fès Agro Distribution","quantity":20,"total_amount":1500.0,"modifications":"Quantité : 30 -> 20","comment":"Ventes de biscuits en baisse cette semaine."},{"approval_id":8,"decided_at":"2026-12-12T18:04:46.184897","decision":"approuve","validator_name":"Karim Bennani","workflow_id":2,"objective":"Prépare le plan d'achat de la semaine 49","order_id":8,"product_name":"Eau minérale 1,5L (x6)","supplier_name":"Distri Atlas Casablanca","quantity":250,"total_amount":5250.0,"modifications":null,"comment":null},{"approval_id":7,"decided_at":"2026-12-12T18:03:46.184897","decision":"approuve","validator_name":"Karim Bennani","workflow_id":2,"objective":"Prépare le plan d'achat de la semaine 49","order_id":7,"product_name":"Beurre doux 250g (x20)","supplier_name":"Sebou Négoce Kénitra","quantity":30,"total_amount":9150.0,"modifications":null,"comment":null},{"approval_id":6,"decided_at":"2026-12-12T18:02:46.184897","decision":"modifie","validator_name":"Karim Bennani","workflow_id":2,"objective":"Prépare le plan d'achat de la semaine 49","order_id":6,"product_name":"Farine de blé T55 25kg","supplier_name":"Fès Agro Distribution","quantity":50,"total_amount":8900.0,"modifications":"Fournisseur : Sebou Négoce Kénitra -> Fès Agro Distribution","comment":"Livraison en 2 jours nécessaire avant le week-end."},{"approval_id":5,"decided_at":"2026-12-12T18:01:46.184897","decision":"approuve","validator_name":"Karim Bennani","workflow_id":2,"objective":"Prépare le plan d'achat de la semaine 49","order_id":5,"product_name":"Sucre en morceaux 1kg (x20)","supplier_name":"Sebou Négoce Kénitra","quantity":80,"total_amount":11040.0,"modifications":null,"comment":null},{"approval_id":4,"decided_at":"2026-12-05T18:04:46.180758","decision":"refuse","validator_name":"Karim Bennani","workflow_id":1,"objective":"Prépare le plan d'achat de la semaine 48","order_id":4,"product_name":"Riz long grain 5kg","supplier_name":"Sebou Négoce Kénitra","quantity":40,"total_amount":2480.0,"modifications":null,"comment":"Stock de riz suffisant : le client grossiste a annulé sa commande."},{"approval_id":3,"decided_at":"2026-12-05T18:03:46.180758","decision":"approuve","validator_name":"Karim Bennani","workflow_id":1,"objective":"Prépare le plan d'achat de la semaine 48","order_id":3,"product_name":"Détergent poudre 5kg","supplier_name":"Hygiène Plus Tanger","quantity":60,"total_amount":5760.0,"modifications":null,"comment":null},{"approval_id":2,"decided_at":"2026-12-05T18:02:46.180758","decision":"modifie","validator_name":"Karim Bennani","workflow_id":1,"objective":"Prépare le plan d'achat de la semaine 48","order_id":2,"product_name":"Lait UHT demi-écrémé 1L (x6)","supplier_name":"Sebou Négoce Kénitra","quantity":200,"total_amount":7800.0,"modifications":"Quantité : 160 -> 200","comment":"Grosse commande d'un client épicier à Rabat : +40 packs."},{"approval_id":1,"decided_at":"2026-12-05T18:01:46.180758","decision":"approuve","validator_name":"Karim Bennani","workflow_id":1,"objective":"Prépare le plan d'achat de la semaine 48","order_id":1,"product_name":"Huile de table Lesieur 5L","supplier_name":"Distri Atlas Casablanca","quantity":120,"total_amount":9900.0,"modifications":null,"comment":null}],"t0":"2026-12-26T16:01:46.184897Z"};
  var realFetch = window.fetch.bind(window);
  var shift = Date.now() - Date.parse(SEED.t0);
  var db = JSON.parse(JSON.stringify(SEED));
  var ACCOUNTS = [{"email":"k.bennani@atlas-distrib.ma","password":"Atlas@2026!","user":{"id":1,"email":"k.bennani@atlas-distrib.ma","full_name":"Karim Bennani","role":"manager"}},{"email":"s.elidrissi@atlas-distrib.ma","password":"Atlas@2026!","user":{"id":2,"email":"s.elidrissi@atlas-distrib.ma","full_name":"Salma El Idrissi","role":"admin"}},{"email":"y.tazi@atlas-distrib.ma","password":"Atlas@2026!","user":{"id":3,"email":"y.tazi@atlas-distrib.ma","full_name":"Youssef Tazi","role":"employee"}}];
  var session = null;
  var plans = {};

  function iso(ms) { return new Date(ms).toISOString().replace('Z', ''); }
  function moved(s) { return iso(Date.parse(s + (/Z$/.test(s) ? '' : 'Z')) + shift); }
  db.workflows.forEach(function (w) { w.created_at = moved(w.created_at); w.updated_at = moved(w.updated_at); });
  db.history.forEach(function (h) { h.decided_at = moved(h.decided_at); });

  function r2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  function r1(x) { return Math.round((x + Number.EPSILON) * 10) / 10; }
  function dh(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DH'; }
  function fail(status, detail) { var e = new Error(detail); e.status = status; return e; }
  function norm(s) {
    return s.toLowerCase().trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/s+$/, '');
  }

  // ---------- Comprendre la demande (règles de secours, sans IA) ----------
  var KEYWORDS = {
    'huile': ['huile', 'zit', 'زيت'],
    'sucre': ['sucre', 'sokkar', 'sukkar', 'سكر'],
    'farine': ['farine', 't7ina', 'dgig', 'دقيق', 'طحين'],
    'lait': ['lait', 'l7lib', '7lib', 'حليب'],
    'fromage': ['fromage', 'frmaj', 'جبن'],
    'thé': ['thé', 'atay', 'أتاي', 'شاي'],
    "produits d'entretien": ['entretien', 'nettoyage', 'javel', 'savon', 'tanqiya', 'تنظيف']
  };
  var DARIJA = ['bghit', 'dyal', 'dial', 'had ', 'simana', 'chhar', 'l7', 'n9', '3la', 'wach'];

  function understand(text) {
    var low = text.toLowerCase();
    var categories = Object.keys(KEYWORDS).filter(function (c) {
      return KEYWORDS[c].some(function (w) { return low.indexOf(w) >= 0; });
    });
    var horizon = /mois|chhar|شهر|month/.test(low) ? 30 : 7;
    var m = low.match(/(\d+)\s*(jours|jour|iyam|يوم|days)/);
    if (m) horizon = Math.min(90, Math.max(1, parseInt(m[1], 10)));
    var budget = null;
    m = low.match(/(?:budget|ميزانية)[^\d]{0,15}(\d[\d\s.,]*)(k\b|mille|alf|ألف)?/) ||
      low.match(/(\d[\d\s.,]*)(k\b|mille|alf|ألف)?\s*(?:dh|mad|dirham|درهم)/);
    if (m) {
      var n = parseFloat(m[1].replace(/[\s,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(/\.+$/, ''));
      if (isFinite(n) && n > 0) budget = m[2] ? n * 1000 : n;
    }
    var langue = /[\u0600-\u06ff]/.test(text) ? 'ar'
      : DARIJA.some(function (h) { return low.indexOf(h) >= 0; }) ? 'darija' : 'fr';
    var intent = /fournisseur|n9aren|comparer/.test(low) ? 'comparer_fournisseurs'
      : /analyse/.test(low) ? 'analyse_stock' : 'plan_achat';
    return { intent: intent, horizon_jours: horizon, categories: categories, budget_max: budget, langue: langue };
  }

  // ---------- Calculs (copie de ai/orkestria/calculs.py) ----------
  var ORDRE = { urgent: 0, moyenne: 1, normale: 2 };

  function analyse(p, horizon) {
    var offers = db.suppliers.filter(function (o) { return o.product_sku === p.sku; });
    if (!offers.length) return null;
    var perDay = p.avg_weekly_sales / 7;
    var cover = perDay > 0 ? p.current_stock / perDay : null;
    var need = perDay * horizon + p.safety_stock - p.current_stock;
    var qty = Math.max(0, Math.ceil(Math.round(need * 1e6) / 1e6));
    if (!qty) return null;
    var rows = offers.map(function (o) {
      return { offer: o, late: cover !== null && cover < o.delivery_days };
    });
    rows.sort(function (a, b) {
      return a.offer.unit_price - b.offer.unit_price || a.offer.delivery_days - b.offer.delivery_days;
    });
    var onTime = rows.filter(function (r) { return !r.late; });
    var pick, why;
    if (rows.length === 1) { pick = rows[0]; why = 'seul_fournisseur'; }
    else if (onTime.length) {
      pick = onTime[0];
      why = pick === rows[0] ? 'moins_cher' : 'plus_rapide_evite_rupture';
    } else {
      pick = rows.slice().sort(function (a, b) {
        return a.offer.delivery_days - b.offer.delivery_days || a.offer.unit_price - b.offer.unit_price;
      })[0];
      why = 'plus_rapide_rupture_inevitable';
    }
    var prio = cover !== null && cover <= pick.offer.delivery_days + 1 ? 'urgent'
      : cover !== null && cover < horizon ? 'moyenne' : 'normale';
    return {
      sku: p.sku, name: p.name, cover: cover === null ? null : r1(cover), prio: prio, qty: qty,
      offer: pick.offer, total: r2(qty * pick.offer.unit_price), why: why
    };
  }

  function plan(products, horizon) {
    var out = products.map(function (p) { return analyse(p, horizon); }).filter(Boolean);
    out.sort(function (a, b) { return ORDRE[a.prio] - ORDRE[b.prio] || (a.cover || 1e9) - (b.cover || 1e9); });
    return out;
  }

  function budgetOf(props, max) {
    var total = r2(props.reduce(function (s, p) { return s + p.total; }, 0));
    var res = { total: total, max: max, over: false, by: 0, postpone: [] };
    if (max === null || total <= max) return res;
    var left = total;
    props.slice().sort(function (a, b) { return ORDRE[b.prio] - ORDRE[a.prio] || b.total - a.total; })
      .some(function (p) {
        if (left <= max) return true;
        res.postpone.push(p.sku);
        left = r2(left - p.total);
        return false;
      });
    res.over = true;
    res.by = r2(total - max);
    return res;
  }

  var GROUPES = {
    moins_cher: 'Fournisseur le moins cher, livré à temps',
    plus_rapide_evite_rupture: 'Fournisseur plus rapide pour éviter la rupture',
    seul_fournisseur: 'Seul fournisseur disponible',
    plus_rapide_rupture_inevitable: 'Fournisseur le plus rapide, rupture quand même probable'
  };

  function explain(intent, props, budget) {
    if (!props.length) {
      return 'Aucun achat nécessaire sur cet horizon : le stock couvre les besoins. ' +
        "Rien n'est commandé sans votre validation.";
    }
    var parts = ["Plan d'achat sur " + intent.horizon_jours + ' jours : ' + props.length +
      ' produit(s) à commander pour un total de ' + dh(budget.total) + '.'];
    var urgent = props.filter(function (p) { return p.prio === 'urgent'; });
    if (urgent.length) {
      parts.push('Urgent : ' + urgent.map(function (p) {
        return p.name + ' (' + p.qty + ' chez ' + p.offer.name + ')';
      }).join(', ') + '.');
    }
    var groups = {};
    props.forEach(function (p) { (groups[p.why] = groups[p.why] || []).push(p.name); });
    Object.keys(groups).forEach(function (k) { parts.push(GROUPES[k] + ' : ' + groups[k].join(', ') + '.'); });
    if (budget.over) {
      parts.push('Budget dépassé de ' + dh(budget.by) + ' ; on peut reporter : ' +
        props.filter(function (p) { return budget.postpone.indexOf(p.sku) >= 0; })
          .map(function (p) { return p.name; }).join(', ') + '.');
    }
    parts.push("Rien n'est commandé sans votre validation.");
    return parts.join(' ');
  }

  // ---------- Routes ----------
  function chat(message) {
    var intent = understand(message);
    var products = db.products, notes = [];
    if (intent.categories.length) {
      var match = function (p, c) { return norm(p.name).indexOf(norm(c)) >= 0; };
      var unknown = intent.categories.filter(function (c) { return !db.products.some(function (p) { return match(p, c); }); });
      if (unknown.length) notes.push('Catégories sans produits dans les données : ' + unknown.join(', '));
      var kept = db.products.filter(function (p) { return intent.categories.some(function (c) { return match(p, c); }); });
      if (kept.length) products = kept;
      else notes.push('Aucune catégorie reconnue : analyse de tout le stock.');
    }
    var props = plan(products, intent.horizon_jours);
    var budget = budgetOf(props, intent.budget_max);
    if (budget.over) {
      notes.push('Budget dépassé de ' + dh(budget.by) + ' : on peut reporter ' +
        props.filter(function (p) { return budget.postpone.indexOf(p.sku) >= 0; }).map(function (p) { return p.name; }).join(', '));
    }
    props.forEach(function (p) {
      if (p.why === 'plus_rapide_rupture_inevitable') notes.push(p.name + ' : rupture probable avant toute livraison');
    });
    var id = Math.max.apply(null, [0].concat(db.workflows.map(function (w) { return w.id; }))) + 1;
    var next = Math.max.apply(null, [0].concat(db.orders.map(function (o) { return o.id; }))) + 1;
    var urgentCount = props.filter(function (p) { return p.prio === 'urgent'; }).length;
    var step = function (name, detail, status) { return { name: name, status: status || 'termine', detail: detail }; };
    var now = iso(Date.now());
    var wf = {
      id: id, user_id: session.id, objective: message, status: props.length ? 'a_valider' : 'termine',
      steps: [
        step('Compréhension de la demande', intent.intent + ', ' + intent.horizon_jours + ' jours, catégories : ' +
          (intent.categories.join(', ') || 'toutes') + ', langue : ' + intent.langue + ' (règles, version web)'),
        step('Collecte des données', products.length + ' produits et ' + db.suppliers.length + ' offres fournisseurs lus'),
        step('Analyse des besoins', props.length + ' produit(s) à commander dont ' + urgentCount + ' urgent(s)'),
        step('Comparaison fournisseurs', 'Prix le plus bas parmi les fournisseurs qui livrent avant la rupture'),
        step('Contrôle du budget', dh(budget.total) + (budget.max === null ? '' :
          ' / budget ' + dh(budget.max) + (budget.over ? ' (dépassé)' : ' (respecté)'))),
        step('Explication', 'Rédigée par les règles intégrées (version web, sans Gemini)'),
        step('Validation humaine', 'En attente de la décision du gérant', props.length ? 'en_attente' : 'termine')
      ],
      recommendation: explain(intent, props, budget), anomalies: notes.length ? notes.join(' | ') : null,
      thread_id: 'web-' + id, created_at: now, updated_at: now
    };
    var orders = props.map(function (p, i) {
      return {
        id: next + i, workflow_id: id, product_sku: p.sku, product_name: p.name, supplier_name: p.offer.name,
        quantity: p.qty, unit_price: p.offer.unit_price, total_amount: p.total,
        delivery_days: p.offer.delivery_days, status: 'a_valider'
      };
    });
    db.workflows.unshift(wf);
    db.orders = db.orders.concat(orders);
    plans[id] = { proposed: budget.total, decisions: [] };
    return { workflow: wf, orders: orders };
  }

  function decide(id, body) {
    if (session.role === 'employee') throw fail(403, 'Accès refusé pour ce rôle');
    var o = db.orders.filter(function (x) { return x.id === id; })[0];
    if (!o) throw fail(404, 'Commande introuvable');
    if (o.status !== 'a_valider') throw fail(400, 'Cette commande a déjà été traitée');
    var changes = [];
    if (body.decision === 'modifie') {
      if (body.supplier_id != null) {
        var s = db.suppliers.filter(function (x) { return x.id === body.supplier_id; })[0];
        if (!s || s.product_sku !== o.product_sku) throw fail(400, 'Fournisseur invalide pour ce produit');
        if (s.name !== o.supplier_name) {
          changes.push('Fournisseur : ' + o.supplier_name + ' -> ' + s.name);
          o.supplier_name = s.name; o.unit_price = s.unit_price; o.delivery_days = s.delivery_days;
        }
      }
      if (body.quantity != null && body.quantity !== o.quantity) {
        changes.push('Quantité : ' + o.quantity + ' -> ' + body.quantity);
        o.quantity = body.quantity;
      }
      if (!changes.length) throw fail(400, 'Aucune modification fournie');
      o.total_amount = r2(o.quantity * o.unit_price);
    }
    o.status = body.decision === 'refuse' ? 'refuse' : 'approuve';
    var wf = db.workflows.filter(function (w) { return w.id === o.workflow_id; })[0];
    db.history.unshift({
      approval_id: Math.max.apply(null, [0].concat(db.history.map(function (h) { return h.approval_id; }))) + 1,
      decided_at: iso(Date.now()), decision: body.decision, validator_name: session.full_name,
      workflow_id: wf.id, objective: wf.objective, order_id: o.id, product_name: o.product_name,
      supplier_name: o.supplier_name, quantity: o.quantity, total_amount: o.total_amount,
      modifications: changes.length ? changes.join(' | ') : null, comment: body.comment || null
    });
    var pl = plans[wf.id];
    if (pl) pl.decisions.push({ d: body.decision, total: body.decision === 'refuse' ? 0 : o.total_amount });
    var rows = db.orders.filter(function (x) { return x.workflow_id === wf.id; });
    if (!rows.some(function (x) { return x.status === 'a_valider'; })) {
      wf.status = rows.some(function (x) { return x.status === 'approuve'; }) ? 'termine' : 'refuse';
      wf.updated_at = iso(Date.now());
      if (pl) {
        var n = pl.decisions.length;
        var pct = function (k) {
          return (Math.round(1000 * pl.decisions.filter(function (x) { return x.d === k; }).length / n) / 10).toFixed(1) + '%';
        };
        var end = pl.decisions.reduce(function (s, x) { return s + x.total; }, 0);
        wf.steps = wf.steps.filter(function (x) { return x.name !== 'Validation humaine'; }).concat([{
          name: 'Validation humaine', status: 'termine',
          detail: 'Accepté ' + pct('approuve') + ' · modifié ' + pct('modifie') + ' · rejeté ' + pct('refuse') +
            ' (' + dh(pl.proposed) + ' proposé -> ' + dh(end) + ' validé)'
        }]);
      }
    }
    return o;
  }

  function route(method, path, body) {
    if (path === '/auth/login') {
      var a = ACCOUNTS.filter(function (x) {
        return x.email === String(body.email || '').trim().toLowerCase() && x.password === body.password;
      })[0];
      if (!a) throw fail(401, 'E-mail ou mot de passe incorrect');
      session = a.user;
      return { access_token: 'web', token_type: 'bearer', user: a.user };
    }
    if (!session) throw fail(401, 'Session expirée');
    var mine = function (w) { return session.role !== 'employee' || w.user_id === session.id; };
    if (path === '/products') return db.products;
    if (path === '/suppliers') return db.suppliers;
    if (path === '/workflows') return db.workflows.filter(mine);
    if (path === '/orders') {
      return db.orders.filter(function (o) {
        return db.workflows.some(function (w) { return w.id === o.workflow_id && mine(w); });
      });
    }
    if (path === '/history') {
      if (session.role === 'employee') throw fail(403, 'Accès refusé pour ce rôle');
      return db.history;
    }
    if (path === '/chat') return chat(String(body.message || '').trim() || "Prépare le plan d'achat");
    if (path.indexOf('/import/') === 0) {
      throw fail(400, "Import Excel : disponible dans l'application complète sur PC, pas dans cette version web.");
    }
    var m = path.match(/^\/orders\/(\d+)\/decision$/);
    if (m && method === 'POST') return decide(parseInt(m[1], 10), body);
    throw fail(404, 'Route inconnue');
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (url.indexOf(BASE) !== 0) return realFetch(input, init);
    init = init || {};
    var path = url.slice(BASE.length);
    var body = {};
    if (typeof init.body === 'string') { try { body = JSON.parse(init.body); } catch (e) { body = {}; } }
    return new Promise(function (resolve) {
      setTimeout(function () {
        var status = 200, data;
        try { data = route((init.method || 'GET').toUpperCase(), path, body); }
        catch (e) { status = e.status || 500; data = { detail: e.message }; }
        resolve(new Response(JSON.stringify(data), { status: status, headers: { 'Content-Type': 'application/json' } }));
      }, path === '/chat' ? 900 : 60);
    });
  };
})();
