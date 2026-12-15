# KLYX — MASTER STATE
Version du dossier de continuité : 2.1
Dernière vérification distante : 15 décembre 2026
Dépôt : https://github.com/klyxxx/klyx
Branche de travail active : `feat/klyx-personal-provider-search-adapter`
PR active : https://github.com/klyxxx/klyx/pull/1010 (branche enfant de #1003)

> **Source de vérité pour les prochaines conversations.** Lire ce fichier avant toute proposition ou modification, puis vérifier l'état réel de la branche et de la CI. Ce document est un instantané daté, pas une preuve que les éléments en attente ont été fusionnés ou déployés.
>
> Ce fichier remplace l'ancien état du 14 août 2026. Les anciennes indications « étape 13.61 en attente » et « budget de construction obligatoirement égal à 0 € » sont obsolètes.

## 1. Vision produit

KLYX devient un assistant IA qui aide les personnes à accomplir leurs tâches quotidiennes, pas seulement à trouver un prestataire ou obtenir une réponse.

L'utilisateur exprime un objectif en langage naturel. KLYX comprend le résultat attendu et les contraintes, prépare un plan, sélectionne les capacités/outils adaptés, demande les informations et autorisations nécessaires, exécute les étapes autorisées, vérifie les résultats avec des preuves et permet de reprendre la mission depuis les plateformes KLYX.

Les services et réservations existants restent un domaine important de KLYX. La nouvelle plateforme de missions personnelles doit étendre le produit existant, pas supprimer le marketplace, les profils client/prestataire ou les flux de réservation.

Premiers domaines personnels à tester : comparaison avant achat, organisation quotidienne et préparation de démarches administratives. Ces cas sont des orientations produit, pas une validation commerciale.

## 2. Plateformes exigées

Les trois surfaces font partie de la vision produit :

| Surface | État observé |
|---|---|
| Web | Application Next.js existante ; PWA installable existante |
| Mobile | Application Expo / React Native existante (Expo 57, React Native 0.86 dans le package mobile) |
| PC | Application desktop native Windows/macOS non identifiée dans le dépôt au dernier audit ; à construire après stabilisation des contrats partagés |

Une seule identité, une seule mémoire autorisée, une seule source de données, les mêmes missions et les mêmes droits doivent être utilisés sur les trois surfaces. Les interfaces doivent être adaptées à chaque écran ; ne pas créer trois backends indépendants.

## 3. Règle d'architecture

**Étendre l'existant. Ne pas reconstruire KLYX.**

Réutiliser les autorités existantes :
- Supabase Auth, comptes et profils ;
- mémoire et préférences actuelles, avec leurs contrôles de consentement ;
- `klyx_workflows`, `klyx_workflow_steps` et `klyx_workflow_events` pour les workflows persistés ;
- `ops_durable_jobs` pour les tâches durables, leases, idempotence, retries et DLQ ;
- `ops_events`, Human Operations, monitoring et moteur d'incidents pour l'audit et les blocages ;
- Stripe et le ledger canonique pour les opérations financières ;
- clients Web Next.js et mobile Expo existants.

Ne pas introduire une deuxième queue, un deuxième ledger, une deuxième autorité d'identité ou une deuxième mémoire utilisateur. Le moteur `lib/durable-orchestration-engine.ts` certifié avec adaptateurs en mémoire ne doit pas être décrit comme un repository Supabase de production. Le repository connecté aux RPC Supabase est `lib/brain/orchestrator/repository.ts`.

## 4. État réel de la transformation — PR #1003

PR : https://github.com/klyxxx/klyx/pull/1003  
Titre : **Start KLYX personal mission experience**  
État lors de la dernière vérification : ouverte, en brouillon, non fusionnée.  
Branche : `feat/unified-mission-platform-foundation`  
HEAD vérifié sur la PR #1003 : `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`

La PR contient 21 fichiers modifiés et une première tranche applicative de la nouvelle expérience :
- ajoute l'intention `personal_task` au routeur d'intentions ;
- étend le workflow Supabase existant au mode `personal` ;
- persiste la mission et son parcours intention → compréhension → plan → exécution → vérification → clôture ;
- relie la création/reprise du workflow à `/api/brain/converse` ;
- affiche un statut de mission dans l'expérience conversationnelle Web ;
- demande au modèle de préparer un plan sans prétendre qu'une action externe a déjà été réalisée ;
- ajoute des tests unitaires et des contrats d'intégration ;
- met à jour Next.js et `eslint-config-next` à 16.5.1 et Vitest à 4.1.12 sur cette branche.

Deux migrations de cette PR :
- `supabase/migrations/20261214150000_klyx_personal_mission_workflow.sql`
- `supabase/migrations/20261214160000_klyx_personal_mission_verified_completion.sql`

La deuxième migration ferme le chemin de fausse complétion : une mission personnelle ne peut pas passer à la clôture par la transition générique. La RPC serveur `klyx_complete_personal_workflow` exige un reçu de vérification typé, lié à un job durable réussi, au même compte et au même workflow, avec référence de résultat et empreinte SHA-256. L'accès à cette RPC est réservé à `service_role`.

**Limites à ne pas masquer :**
- le handler `personal_provider_search` et la persistance des artefacts de résultats ne sont pas encore implémentés ; le parcours ne réalise donc pas encore une recherche de prestataires de bout en bout ;
- l'interface mobile n'affiche pas encore le dossier et le statut des missions personnelles ; la parité Web/mobile n'est pas terminée ;
- l'application desktop native n'est pas incluse ;
- l'accès aux outils pendant 24 h, le registre commercial d'outils, les quotas et l'abonnement facultatif ne sont pas encore livrés ;
- la PR et ses migrations ne sont pas fusionnées ni appliquées à Supabase de production.

La PR n'est donc pas le produit KLYX complet. C'est la première tranche persistée de la transformation.


## 4.1 Première capacité personnelle — PR #1010

PR : https://github.com/klyxxx/klyx/pull/1010  
Titre : **feat: add personal provider search adapter**  
Branche : `feat/klyx-personal-provider-search-adapter`  
Base : `feat/unified-mission-platform-foundation`, SHA `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`  
HEAD au relevé initial : `40969292d7d976acd8d612026e33c27738d85be9`  
État : OPEN, DRAFT, non fusionnée ; GitHub indiquait `mergeable=true` après création.

Cette tranche :
- extrait `searchProviders(filters)` du cœur de route pour que l'API existante et le futur worker réutilisent le même moteur ;
- ajoute `lib/brain/orchestrator/personal-provider-search.ts`, serveur uniquement ;
- valide strictement service, ville, pays, date, horaires, budget et tri ;
- réutilise la recherche publiée et les filtres de qualification/zones déjà existants ;
- limite le résultat privé à 12 fiches projetées sans prénom, nom ni avatar ;
- produit une empreinte SHA-256 déterministe ;
- distingue `results` et `no_results` ; une recherche sans résultat n'est pas artificiellement transformée en réussite de mission ;
- ajoute tests unitaires et contrat d'intégration.

**Limites non masquées :** ce n'est pas encore le worker `personal_provider_search` complet. L'adaptateur n'enfile pas de job, ne persiste pas encore un artefact privé, ne fournit pas de `result_ref` durable et n'appelle pas la RPC de clôture. Aucune migration n'a été créée ou appliquée. Les checks CI n'étaient pas encore retournés pour le HEAD initial de #1010.

## 4.2 Flux économiques en parallèle

- #1007 — décisions commerciales : OPEN, non-draft, sur #1003.
- #1008 — noyau de politique pure : OPEN, non-draft, empilé sur #1007.
- #1009 — ADR d'extension du ledger commercial : OPEN, non-draft, empilé sur #1008.
- Le ledger canonique actuel est booking-scoped ; l'ADR #1009 propose une extension additive, sans deuxième ledger ni booking artificiel.
- Les entitlements persistants, l'intégration checkout/webhook et les RPC de quotas ne sont pas encore implémentés.
- Les PR commerciales sont des branches sœurs de #1010 sous #1003 ; respecter leur ordre interne de dépendance et ne pas les fusionner automatiquement.

## 5. Dernière validation CI — 15 décembre 2026

### PR #1003 — fondation des missions personnelles
HEAD : `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`, OPEN / DRAFT.
Contrôles terminés avec success sur ce SHA :
- KLYX E2E
- KLYX Complete Engine Certification
- KLYX Golden Path
- KLYX Performance Certification
- KLYX Tolgee Catalog Certification
- KLYX Security Certification
- KLYX Autonomous Offline Certification
- KLYX Provider Storage Golden

Les deux contrôles Stripe spécialisés sont **skipped** et ne constituent pas une validation des ventes commerciales KLYX.

### PR #1004 — mobile
HEAD : `7dea2cb81e956477b603c806b82d5d3633ab5300`, OPEN / DRAFT. Son Mobile CI est success sur ce SHA. Sa base SHA reste ancienne par rapport à #1003 ; réaligner avant fusion.

### PR #1005 — blueprint
HEAD : `0de7fa48cf7ab004d2d1eea9f0bacdb0946d1dec`, OPEN / DRAFT. Aucun workflow retourné au contrôle ; GitHub indiquait mergeable=false. Sa base SHA est ancienne ; réaligner avant fusion.

### PR #1010 — adaptateur de recherche prestataires
HEAD initial : `40969292d7d976acd8d612026e33c27738d85be9`, OPEN / DRAFT. Aucun workflow retourné sur la branche enfant. Les workflows E2E et Complete Engine filtrent leurs événements pull_request sur une base `main` ; #1010 cible #1003, donc la CI ne se déclenche pas sur cette base. Aucun succès CI n'est présumé ; prévoir un workflow_dispatch sur le SHA exact ou une validation quand la branche ciblera main.

### PR #1007 / #1008 / #1009 — économie
Restent ouvertes et non fusionnées. Aucun workflow n'était retourné pour leurs HEAD exacts au relevé précédent. Recontrôler l'état et les checks avant revue.

Aucune migration Supabase de mission ou commerciale n'a été appliquée à la production. Aucun paiement Stripe TEST/LIVE ni remboursement n'a été exécuté dans cette tâche.

## 6. Prochaine action exacte

### Missions / assistant
1. Obtenir et examiner CI sur le HEAD courant de #1010 ; corriger toute régression sur le SHA exact.
2. Ajouter la persistance privée et durable de l'artefact de recherche, avec ownership compte/workflow, `result_ref`, SHA-256 et lecture serveur autorisée.
3. Relier cette exécution au worker existant `ops_durable_jobs` par un handler allowlisté `personal_provider_search`, avec idempotence, lease/fencing, retries et payload borné.
4. Mettre à jour la mission vers `verification` et appeler `klyx_complete_personal_workflow` seulement après relecture de l'artefact et vérification de son empreinte. Un résultat vide doit rester non complété / demander une autre contrainte.
5. Mettre à jour le dossier et la reprise Web/mobile sur le même contrat.

### Économie — en parallèle
1. Relire l'ADR de #1009 et stabiliser l'extension du ledger canonique.
2. Générer les futures migrations depuis un clone local exact avec la CLI Supabase du dépôt, puis tester sur PostgreSQL 17 isolé.
3. Implémenter les entitlements persistants et RPC atomiques ; étendre le webhook Stripe existant ; tester en Stripe TEST.

Les prix et quotas exacts restent non définis ; le comportement d'un job déjà commencé à l'expiration reste à décider. Ne pas créer de seconde queue, de ledger, de webhook endpoint, ni effectuer de migration de production ou d'action financière LIVE.

## 7. Modèle produit et commercial

Orientations actuelles :
- assistant conversationnel central, pas un marketplace classique comme écran d'entrée ;
- compte unique et profils KLYX multiples ;
- mémoire personnelle contrôlée et mission indépendante de la conversation ;
- outils sélectionnés selon la demande ;
- accès gratuit, achat ponctuel d'un outil pour 24 h et abonnement facultatif envisagés ;
- Belgique comme marché de lancement à tester, puis expansion progressive vers les marchés européens adaptés, notamment francophones.

Le modèle d'accès 24 h, les tarifs, les quotas, la rentabilité par mission et la volonté de payer restent à construire et à valider. Ne pas présenter ces éléments comme déjà disponibles ou validés. Ne pas fixer les prix avant mesure des coûts réels et tests utilisateurs.

## 8. Budget et fournisseurs

La contrainte générale de construction à 0 € est **supprimée**.

Les services payants, API et outils professionnels peuvent être utilisés lorsqu'ils apportent une capacité réelle. Règles :
- dépenses de construction autorisées dans un budget explicite et suivi ;
- chaque capacité payante doit avoir un coût mesuré, des quotas et des plafonds ;
- le mode `zero` reste utile pour les tests qui doivent garantir zéro appel externe ;
- le mode `guarded` est l'orientation pour les fournisseurs payants approuvés, avec limites et télémétrie ;
- ne pas activer silencieusement un abonnement, augmenter un plan, dépasser un quota ou déclencher une dépense ;
- ne pas présumer que les clés ou fournisseurs payants sont configurés ou actifs : vérifier leur état sans révéler de secret.

Le zéro euro n'est plus un objectif obligatoire ; les dépenses incontrôlées ne sont pas autorisées pour autant.

## 9. Invariants de sécurité non négociables

- Le LLM comprend, reformule et propose ; il n'est pas l'autorité métier et ne peut pas falsifier un résultat.
- Pas de dispatch arbitraire d'actions depuis un prompt : chaque capacité a un handler typé et explicitement enregistré.
- Vérifier l'authentification, l'appartenance au compte, les permissions, les quotas et le budget côté serveur.
- Conserver idempotence, version fencing, leases, audit et reprise sûre après erreur.
- Pas de complétion sans preuve vérifiée.
- Confirmation explicite avant publication sur le marché, sélection finale d'un prestataire, réservation, paiement, remboursement/annulation financière ou autre action externe sensible/engageante.
- Réservation et paiement restent deux frontières distinctes ; confirmer une réservation ne déclenche jamais silencieusement un paiement.
- Pas de migration Supabase en production ni de déploiement production sans demande/autorisation explicite.
- Ne jamais afficher, demander ou committer `.env.local`, mots de passe, clés API, tokens ou secrets. Documenter les noms de variables seulement.
- Ne jamais mettre les mots de passe ou tokens de session dans `localStorage`.
- Ne jamais utiliser un script d'audit pour écrire dans la base de production.

## 10. Règles de travail pour les prochaines conversations

- Agir comme architecte logiciel et continuer le dépôt existant ; ne pas recommencer le projet.
- Lire `AGENTS.md`, ce fichier et `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md` avant tout changement.
- Vérifier le HEAD et la CI les plus récents ; une réussite sur un ancien commit ne valide pas le nouveau.
- Travailler sur la branche de la PR active, sauf décision contraire motivée.
- Une évolution à la fois ; diagnostiquer avant de modifier.
- Fournir les fichiers complets ou un patch PowerShell autonome et robuste, avec chemins exacts.
- Ne pas avancer si le contrôle courant échoue.
- Ne pas demander une information déjà présente dans le dépôt ou cette archive.
- L'utilisateur préfère des instructions directes et des réponses compactes ; automatiser les vérifications sûres lorsque les outils le permettent.

## 11. Vérifications locales habituelles

Depuis la racine du dépôt sous Windows / PowerShell :

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
```

Si le client mobile est modifié :

```powershell
npm --prefix mobile run typecheck
```

Ajouter les tests E2E, de sécurité, de migrations isolées ou de charge pertinents selon le changement. Les commandes ci-dessus ne remplacent pas la lecture du statut CI.

Ne pas prétendre avoir exécuté des tests localement si seul GitHub Actions a été consulté.

## 12. Sources de continuité à lire

1. `docs/KLYX_MASTER_STATE.md` — état courant, décisions, tâches et limites.
2. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md` — architecture du moteur de missions.
3. `docs/KLYX_CONTINUITY_STATE.json` — état machine lisible.
4. `docs/KLYX_NEXT_SESSION_PROMPT.md` — prompt normal de reprise.
5. `docs/KLYX_EMERGENCY_PROMPT.txt` — prompt court en cas de perte de contexte.
6. `docs/KLYX_RECOVERY_GUIDE.md` — procédures de récupération.

**Règle finale :** préserver ce qui fonctionne, prouver chaque capacité nouvelle, mettre à jour ce fichier après chaque changement important et ne jamais confondre code présent dans une PR, code fusionné et code déployé.
