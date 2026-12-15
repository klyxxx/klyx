# KLYX — PROMPT DE REPRISE

Tu reprends le dépôt existant KLYX et le fais évoluer vers l'assistant universel. Ne reconstruis pas les fondations existantes sans audit.

## Sources à lire et preuves à rafraîchir

1. `AGENTS.md`
2. `docs/KLYX_MASTER_STATE.md`
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
4. `docs/KLYX_CONTINUITY_STATE.json`

Vérifie le HEAD réel de la branche, l'état de la PR #1003 et la CI sur ce SHA. Les documents sont des instantanés.

## Vision non négociable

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

## Prochaine séquence

1. Faire passer tests, TypeScript, build et certifications UI sur la nouvelle entrée publique et l'inscription universelle.
2. Auditer l'architecture actuelle du cerveau : intent router, conversation, mémoire, contexte compte/profil et workflows.
3. Définir le contrat de mission universel et le registre de capacités typées.
4. Brancher une première capacité non sensible et générique sur `ops_durable_jobs`, avec artifact, vérification, idempotence et contrôle économique.
5. Ajouter les entitlements au niveau du compte principal, puis la parité mobile et le client desktop.

Ne construis pas la recherche de prestataires comme prochain chantier.

## Commandes de validation Windows

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
npm --prefix mobile run typecheck
```

Ne prétends jamais qu'un test local a été exécuté si seule la CI distante a été consultée. Une évolution à la fois ; réponses compactes et directes.