# KLYX — PROMPT DE REPRISE

Tu reprends le dépôt existant KLYX et le fais évoluer vers l'assistant universel. Ne reconstruis pas les fondations existantes sans audit.

## Sources à lire et preuves à rafraîchir

1. `AGENTS.md`
2. `docs/KLYX_PRODUCT_CHARTER.md` — source of truth for what KLYX must become
3. `docs/KLYX_MASTER_STATE.md` — verified implementation state
4. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
5. `docs/KLYX_CONTINUITY_STATE.json`

Vérifie le HEAD réel de la branche, l'état de la PR #1003 et la CI sur ce SHA. Les documents sont des instantanés.

## Vision non négociable

La charte `docs/KLYX_PRODUCT_CHARTER.md` est la référence produit complète. En cas d'arbitrage fonctionnel, s'y conformer ou proposer une révision explicite ; ne pas laisser une fonctionnalité historique modifier la direction du produit.

KLYX est un assistant IA qui accomplit les tâches quotidiennes :
- comprend le but et les contraintes ;
- demande les précisions manquantes ;
- construit un plan ;
- choisit des capacités/outils typés ;
- demande les autorisations ;
- exécute les étapes autorisées ;
- vérifie les résultats ;
- conserve les preuves et permet de reprendre les missions.

Le marketplace, les profils client/prestataire, la recherche de prestataires et les réservations ne sont plus l'identité du produit. Ces flux deviennent des capacités secondaires appelées par le cerveau lorsque le besoin l'exige.

## Modèle de compte et économique

- Un compte principal peut contenir plusieurs profils.
- Les achats, les quotas et les abonnements appartiennent au compte principal et s'appliquent selon les droits de ses profils.
- Accès gratuit, achat ponctuel d'une capacité pour 24 heures et abonnement facultatif sont des hypothèses à construire et tester.
- Ne pas fixer les prix avant mesure des coûts.
- Pas d'abonnement automatique ni de dépense non autorisée.

## Architecture à réutiliser

Réutilise Supabase Auth, comptes/profils, mémoire avec consentement, conversation, workflows, `ops_durable_jobs`, audit/Human Operations, ledger, Stripe et les clients Next.js/Expo existants. Ne crée pas une deuxième queue, mémoire, identité, ledger ou backend.

Le LLM n'est pas une autorité métier. Chaque capacité doit avoir un contrat typé, un handler serveur enregistré, des permissions, un budget, une idempotence et une preuve attendue. Aucune action sensible sans confirmation explicite.

## Migration de l'ancien produit

- Ne réintroduis pas le choix client/prestataire dans les nouvelles inscriptions.
- Ne réintroduis pas le marketplace dans l'accueil ou la navigation primaire.
- Préserve données, profils historiques et flux financiers tant que leurs consommateurs n'ont pas été audités.
- N'efface aucune table et n'applique aucune migration en production sans autorisation explicite.
- La valeur Auth technique `account_type: "client"` est temporairement conservée pour compatibilité du schéma ; elle ne doit pas déterminer les capacités métier.

## État du registre de capacités

Le registre `lib/brain/capabilities/registry.ts` existe et est utilisé par `lib/brain/orchestrator/assistant-workflow.ts`.

Trois capacités sont activées dans le registre :
- `mission.workflow.create_or_resume`
- `mission.workflow.find_latest_active`
- `research.web.search`

`research.web.search` est une capacité serveur en lecture seule, avec handler fixe, worker durable versionné, API authentifiée, confirmation explicite par mission et reçu à empreinte SHA-256. Le worker appelle une seule fois OpenAI Responses `web_search`, reprend uniquement l'objectif initial de la mission et limite chaque job à une tentative pour éviter les recherches facturables en double après un résultat réseau incertain. La route de statut vérifie l'empreinte du reçu avant de restituer les sources. La capacité reste bloquée par défaut : flag de recherche absent, contrôle des dépenses externes en mode zéro et scheduler de mission désactivé. Les preuves vérifient l'intégrité de la liste de sources, pas la vérité indépendante de chaque affirmation. Les artefacts réutilisables, la vérification factuelle indépendante, le suivi durable des coûts, les budgets partagés et les entitlements ne sont pas livrés. Ouverture de sources, comparaison, documents, publication et paiement restent planifiés et non dispatchables.

Le contexte mémoire du moteur personnel n'est pas encore universalisé. `client-memory-context` reste lié aux données historiques client/service. Utiliser une couche séparée, neutre, par profil et activée explicitement avant tout raccordement.

## Prochaine séquence

1. Vérifier le HEAD actuel de la PR #1003 et exiger la CI complète verte sur ce SHA exact ; le dernier HEAD vérifié avant cette mise à jour documentaire est `b211bef0be5765e8a56fa1f52b9e146c29b88bcf`.
2. Garder la recherche désactivée par défaut. Auditer la migration `20261216153000_klyx_web_research_worker.sql` et certifier le dispatcher en environnement isolé sans appel OpenAI réel. Aucun déploiement, migration de production, activation du scheduler ou dépense externe dans cette tranche.
3. Ajouter un stockage générique d'artefacts réutilisables avec contrôles d'accès, empreintes, rétention et vérification factuelle indépendante des sources/citations.
4. Ajouter un suivi durable des coûts et des plafonds partagés ; entitlements et quotas au compte principal après mesure des coûts réels.
5. Certifier perte de réponse, absence de retry facturable, replay, idempotence, version fencing et escalade Human Ops.
6. Assurer la reprise web/mobile, puis concevoir desktop.

Ne construis pas la recherche de prestataires comme prochaine fonctionnalité isolée.

## Commandes de validation Windows

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
npm --prefix mobile run typecheck
```

Ne prétends jamais qu'un test local a été exécuté si seule la CI distante a été consultée. Une évolution à la fois ; réponses compactes et directes.