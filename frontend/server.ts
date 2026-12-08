import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/assistant', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        "Clé GEMINI_API_KEY non configurée côté serveur. Vérifiez votre clé dans Settings > Secrets.",
    });
    return;
  }

  try {
    const { message, inventory, suppliers, pendingOrders, businessMemory, userRole } = req.body;

    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Le message utilisateur est requis.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `Tu es OrkestrIA, l'orchestrateur intelligent des opérations pour les PME marocaines (distributeurs et grossistes).
Principe directeur (Human Advantage) : L'IA prépare, calcule, compare et recommande ; l'humain comprend, corrige, décide et autorise. Aucune commande n'est exécutée sans validation humaine.

Formule métier obligatoire pour le calcul des quantités à commander :
Q_à_commander = max(0, Stock_cible - Stock_disponible - Commandes_en_cours)

Règles strictes :
- Réponds toujours en français professionnel, clair, concis et orienté décision.
- Utilise uniquement les produits, stocks, prix (en DH), délais (en jours) et fournisseurs fournis dans le contexte ci-dessous. N'invente jamais de produits ni de prix fictifs.
- Respecte et cite explicitement la Mémoire Métier (ex. plafond budgétaire sans accord direction, délai maximal, fournisseur prioritaire) si elle s'applique.
- Justifie toujours le compromis Prix vs Délai lorsqu'il y a un risque de rupture de stock.
- Décompose ta réponse en un workflow opérationnel de 5 étapes précises et propose un bon de commande brouillon prêt pour la validation du responsable.`;

    const contextPayload = JSON.stringify(
      {
        userRole,
        businessMemory,
        inventory,
        suppliers,
        pendingOrders,
      },
      null,
      2
    );

    const prompt = `Contexte opérationnel actuel de l'entreprise (données réelles importées) :
${contextPayload}

Demande du responsable (${userRole || 'Gérant'}) :
"${message}"`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description:
                'Réponse analytique structurée en français expliquant les besoins détectés, les calculs, le comparatif fournisseurs et les recommandations.',
            },
            workflowTitle: {
              type: Type.STRING,
              description: "Titre court du workflow d'orchestration généré (ex: Réapprovisionnement Hebdomadaire S24).",
            },
            steps: {
              type: Type.ARRAY,
              description: 'Les 5 étapes du workflow orchestré.',
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  source: { type: Type.STRING },
                  status: { type: Type.STRING },
                },
                required: ['title', 'detail', 'source', 'status'],
              },
            },
            recommendedItems: {
              type: Type.ARRAY,
              description: 'Liste des lignes de commande recommandées pour les produits nécessitant un réapprovisionnement.',
              items: {
                type: Type.OBJECT,
                properties: {
                  productId: { type: Type.STRING },
                  productName: { type: Type.STRING },
                  sku: { type: Type.STRING },
                  currentStock: { type: Type.NUMBER },
                  targetStock: { type: Type.NUMBER },
                  inTransit: { type: Type.NUMBER },
                  recommendedQty: { type: Type.NUMBER },
                  supplierId: { type: Type.STRING },
                  supplierName: { type: Type.STRING },
                  unitPrice: { type: Type.NUMBER },
                  deliveryDays: { type: Type.NUMBER },
                  rationale: { type: Type.STRING },
                },
                required: [
                  'productId',
                  'productName',
                  'sku',
                  'currentStock',
                  'targetStock',
                  'inTransit',
                  'recommendedQty',
                  'supplierId',
                  'supplierName',
                  'unitPrice',
                  'deliveryDays',
                  'rationale',
                ],
              },
            },
            anomalies: {
              type: Type.ARRAY,
              description: 'Alertes ou anomalies détectées (rupture imminente, dépassement plafond budgétaire, fichier obsolète).',
              items: { type: Type.STRING },
            },
          },
          required: ['reply', 'workflowTitle', 'steps', 'recommendedItems', 'anomalies'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json(parsed);
  } catch (err: unknown) {
    console.error('Gemini API Error:', err);
    const msg = err instanceof Error ? err.message : 'Erreur lors de la communication avec Gemini.';
    res.status(500).json({ error: msg });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OrkestrIA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
