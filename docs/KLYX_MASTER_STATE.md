# KLYX — MASTER STATE
Version du dossier de continuité : 2.0
Dernière vérification distante : 14 décembre 2026 — mise à jour après le correctif visuel
Dépôt : https://github.com/klyxxx/klyx
Branche de travail active : `feat/unified-mission-platform-foundation`
PR active : https://github.com/klyxxx/klyx/pull/1003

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
HEAD vérifié : `5f93d3ebadf3a144eeb7eddc06bf568df8638fd1`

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

## 5. Dernière validation CI — HEAD `5f93d3e`

La certification visuelle avait échoué sur l'ancien HEAD `2b400a9` : la suggestion « Comparer avant un achat » passait sur deux lignes et décalait la zone de conversation. Il s'agissait d'un changement d'interface intentionnel dont le libellé était trop long.

Correction appliquée sur le HEAD actuel :
- la suggestion reste « Comparer avant un achat » comme intention ;
- les libellés visibles sont raccourcis dans les quatre langues : `Compare offers`, `Offertes vergelijken`, `Angebote vergleichen`, `Comparer des offres`.

Contrôles observés sur le HEAD `5f93d3ebadf3a144eeb7eddc06bf568df8638fd1` :
- Security Certification : réussite ;
- Provider Storage Golden : réussite ;
- Tolgee Catalog Certification : réussite ;
- Autonomous Offline Certification : réussite ;
- Deterministic DEMANDER + GAGNER durable engine : réussite ;
- Golden Path isolated verification : réussite ;
- Complete DEMANDER + GAGNER engine : réussite ;
- k6 + ApacheBench Performance Certification : réussite.

Le run E2E `49339887522` a été annulé avant le démarrage des tests navigateur, car les exécutions de PR partagent un groupe de concurrence et la PR #1006 utilisait déjà ce groupe. Ce n'est pas un échec du code, mais le dernier HEAD n'a pas encore reçu son nouveau résultat navigateur. La certification UX / Visual dépend de ce job ; elle n'a donc pas encore été rejouée sur ce HEAD.

Les certifications Stripe TEST spécialisées restent ignorées par leurs conditions de déclenchement. Aucun paiement Stripe LIVE n'a été exécuté.

## 6. Prochaine action exacte

1. Laisser terminer le run navigateur de la PR documentaire #1006, qui occupe actuellement le groupe E2E partagé.
2. Déclencher ensuite un nouveau run E2E sur le HEAD actuel de `feat/unified-mission-platform-foundation`.
3. Vérifier Playwright browser verification et KLYX UX / Visual Certification sur le même SHA.
4. Si la certification visuelle échoue encore, lire l'artifact de ce nouveau run. Ne modifier le snapshot que si la nouvelle capture démontre un changement visuel intentionnel et approuvé ; ne pas réduire les seuils de comparaison pour masquer le défaut.
5. Attendre que tous les contrôles requis soient verts sur le HEAD final avant de marquer la PR prête.

Après cette validation, reprendre la prochaine évolution fonctionnelle : relier une première action non sensible à un handler explicitement typé sur `ops_durable_jobs`, avec idempotence, permissions, budget, stockage du résultat et preuve vérifiable. Ne jamais marquer la mission terminée avant vérification effective.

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
