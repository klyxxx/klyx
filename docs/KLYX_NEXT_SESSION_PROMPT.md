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

Deux capacités seulement sont activées :
- `mission.workflow.create_or_resume`
- `mission.workflow.find_latest_active`

Les capacités de recherche web, comparaison, rédaction de documents, publication et paiement sont référencées comme planifiées et restent non exécutables. Le dispatcher générique, les artefacts vérifiés, les budgets et les entitlements ne sont pas livrés.

Le contexte mémoire du moteur personnel n'est pas encore universalisé. `client-memory-context` reste lié aux données historiques client/service. Utiliser une couche séparée, neutre, par profil et activée explicitement avant tout raccordement.

## Prochaine séquence

1. Vérifier le HEAD et terminer tests, TypeScript, build et certifications CI ; traiter chaque échec réel.
2. Ajouter le contrat structuré de mission universelle : objectif, contraintes, étapes typées, dépendances et validation stricte des identifiants de capacité.
3. Implémenter le dispatcher générique sur `ops_durable_jobs` existant, avec idempotence, leases/fencing, retries, DLQ et journalisation.
4. Construire la mémoire universelle par profil, limitée aux préférences autorisées, avec usage explicite et journal d'accès.
5. Livrer la recherche web en lecture seule avec sources, artefacts et preuve de vérification.
6. Ajouter entitlements, quotas et budgets au compte principal après mesure des coûts.
7. Assurer la reprise web/mobile, puis concevoir desktop.

Ne construis pas la recherche de prestataires comme prochaine fonctionnalité isolée.

## Commandes de validation Windows

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
npm --prefix mobile run typecheck
```

Ne prétends jamais qu'un test local a été exécuté si seule la CI distante a été consultée. Une évolution à la fois ; réponses compactes et directes.