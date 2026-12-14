# KLYX — IMPLEMENTATION STATE

> Photo vérifiée du dépôt et des PR ; ce document décrit l'état réel, pas la cible.
> Dernière vérification : 14 décembre 2026, 19:43 CET.
> Dépôt : https://github.com/klyxxx/klyx

## 1. Source de vérité sur main

- Dépôt : public, klyxxx/klyx.
- Branche par défaut : main.
- SHA main lu pendant l'audit : aaf1fb6bcf70dbda0d1c0d2692b921a9927f21f6.
- package.json sur main : Next.js 16.3.6, React 19.2.4, Supabase JS 2.111.0, Stripe 22.4.0, Vitest 4.1.10 (versions déclarées dans le manifeste).
- Le précédent docs/KLYX_MASTER_STATE.md était daté du 14 août 2026 et imposait un objectif de développement à 0 € avec Next.js 16.2.12 et l'étape 13.61 comme position courante. Ces éléments sont historiques, pas l'état actuel.

## 2. PR ouvertes observées

### PR #1003 — Start KLYX personal mission experience

- URL : https://github.com/klyxxx/klyx/pull/1003
- Branche : feat/unified-mission-platform-foundation
- Base : main
- HEAD vérifié : a0d0153756e4a5cc8ac6c97fd196b5e74e58decc
- État : OPEN, DRAFT, non fusionnée ; GitHub indiquait mergeable=true au dernier relevé.
- 21 fichiers changés selon les métadonnées GitHub.
- Ajoute l'intention personal_task, le mode personal au workflow existant, la persistance via /api/brain/converse et un premier indicateur de mission dans l'assistant web.
- Aucune action externe personnelle n'est encore exécutée par cette PR : pas de recherche opérée par handler, achat, réservation, email ou paiement.

**Correction de vérité de mission incluse :**
- Le passage personnel verification → closure est retiré du RPC de transition ordinaire.
- La nouvelle migration 20261214160000_klyx_personal_mission_verified_completion.sql ajoute klyx_complete_personal_workflow.
- La clôture exige un reçu typé klyx_provider_search_result issu de klyx_internal_provider_search, référant un job personal_provider_search réussi, avec le même compte, la même mission et le même result_ref.
- La clôture est version-fencée et idempotente uniquement pour le même reçu.
- La RPC de clôture est réservée à service_role ; PUBLIC, anon et authenticated en sont révoqués.
- Tests unitaires et test de contrat d'intégration ajoutés pour la machine d'état et le reçu.

**Limite importante :** le handler personal_provider_search, la persistance effective de l'artefact de résultat et le worker de mission ne sont pas encore implémentés. La fermeture mensongère est bloquée, mais le parcours recherche → preuve → clôture n'est pas encore opérationnel de bout en bout.

**CI observée sur le HEAD dedef693d93d0cef0edf71a5855324b29796585d :**
- Tolgee Catalog Certification : success.
- Security Certification : aucun résultat n'était listé pour ce HEAD au dernier relevé ; ne pas le considérer comme passé.
- Autonomous Offline Certification et Provider Storage Golden : queued.
- KLYX E2E, Complete Engine, Golden Path et Performance : pending.
- Les deux workflows Stripe TEST spécialisés : skipped par leurs conditions de déclenchement.
- Les états queued/pending/skipped ne sont pas des succès.

**CI du HEAD actuel a0d0153756e4a5cc8ac6c97fd196b5e74e58decc, recontrôlée le 14 décembre 2026 :** KLYX E2E, Complete Engine, Golden Path, Performance, Tolgee, Security, Autonomous Offline et Provider Storage sont tous terminés avec success. Les deux certifications Stripe TEST spécialisées restent skipped. Aucun test Stripe TEST de vente d'outils/abonnement n'existe encore.

Les exécutions d'un HEAD antérieur ont eu des résultats différents, dont un écart UX screenshot desktop ; ils ne sont pas transférables à ce HEAD. Le polissage visuel est volontairement différé conformément à la priorité fonctionnelle actuelle.

### PR #1004 — Expose personal missions in KLYX mobile

- URL : https://github.com/klyxxx/klyx/pull/1004
- Branche : feat/mobile-personal-mission-experience
- Base : feat/unified-mission-platform-foundation (empilée sur #1003).
- HEAD vérifié : 4b3d25a8faf0d79a899e4ac17d396d7b74cc88b0
- Base SHA vérifié : dedef693d93d0cef0edf71a5855324b29796585d
- État : OPEN, DRAFT, non fusionnée ; GitHub indiquait mergeable=true après réalignement.
- 6 fichiers changés.
- Ajoute GET /api/mobile/personal-missions, une lecture compte/profil-scopée, la liste des missions dans Activity et la reprise de conversation dans Expo.
- N'ajoute ni action externe, ni nouvelle identité, ni ledger, ni queue.

**CI :** le nouveau HEAD réaligné avait un workflow KLYX Mobile CI queued au dernier relevé. Sur l'ancien HEAD, les jobs mobile-boundary, mobile-client et la génération native iOS avaient terminé en success ; ces résultats doivent être réexécutés sur le nouveau HEAD. Aucun test visuel sur iPhone réel n'est attesté.

### PR #1005 — Canonical KLYX product blueprint

- URL : https://github.com/klyxxx/klyx/pull/1005
- Branche : docs/klyx-master-blueprint-2026-12
- Base : feat/unified-mission-platform-foundation (empilée sur #1003).
- HEAD vérifié : dc16db16ca4758a4608f72aed973e559eb9ace5c
- Base SHA vérifié : dedef693d93d0cef0edf71a5855324b29796585d
- État : OPEN, DRAFT, non fusionnée ; mergeable=true au dernier relevé.
- 11 fichiers changés : quatre documents produit canoniques et sept pointeurs/compatibilités historiques.
- Aucun code runtime, client ou migration Supabase ajouté par cette PR documentaire.
- Les checks du nouveau HEAD doivent être relus sur GitHub ; aucun résultat vert n'est présumé.

## 2.4 Évolutions commerciales en cours

### PR #1007 — décisions commerciales canoniques
- URL : https://github.com/klyxxx/klyx/pull/1007
- Branche : `docs/klyx-commercial-access-model-2026-12-14`
- HEAD de la branche documentaire avant la tranche code : `af3f7d1486dd5e4fa3abe9b53d1c284c538aef30`
- État vérifié le 14 décembre 2026 : OPEN, non-draft (prête pour revue), non fusionnée ; cible #1003.
- Met à jour MASTER_BLUEPRINT, DECISION_REGISTER, REQUIREMENTS_TRACEABILITY et IMPLEMENTATION_STATE.
- Aucun runtime ni migration dans cette PR.

### PR #1008 — noyau de politique commerciale
- URL : https://github.com/klyxxx/klyx/pull/1008
- Branche : `feat/klyx-commercial-policy-core`
- HEAD : `892ec33f5f079ec642639fd74c675ecd5b45b0a1`
- État vérifié le 14 décembre 2026 : OPEN, non-draft (prête pour revue), non fusionnée ; empilée sur #1007.
- Ajoute `lib/commercial/access-policy.ts` et ses tests unitaires.
- Implémente uniquement les fonctions de politique déterministes ; aucune persistance, API, Checkout ou webhook d'entitlement n'est encore intégrée.
- Aucun workflow n'était retourné pour ce HEAD exact lors de la vérification du 14 décembre 2026 à 19:36 CET ; ne pas considérer les tests comme passés.


### PR #1009 — architecture du ledger commercial
- URL : https://github.com/klyxxx/klyx/pull/1009
- Branche : `docs/klyx-commercial-ledger-extension-adr`
- Base : `feat/klyx-commercial-policy-core`, SHA `892ec33f5f079ec642639fd74c675ecd5b45b0a1`.
- HEAD : à relire sur GitHub avant chaque session ; cette PR reçoit également ses propres mises à jour de continuité.
- État : OPEN, non-draft, non fusionnée ; GitHub indiquait `mergeable=true` après les mises à jour documentaires. Recontrôler le statut, le HEAD et les workflows avant revue/merge.
- Ajoute uniquement `docs/architecture/KLYX_COMMERCIAL_BILLING_RUNTIME_ADR.md`.
- Découverte : le ledger canonique actuel est booking-scoped (`booking_id NOT NULL`) ; ses append RPC, wrappers serveur, lecteurs de réconciliation et certifications reposent sur ce contrat.
- Recommande une extension additive du ledger existant avec référence de sujet non-réservation, tout en préservant la projection/réconciliation booking. Sépare la vérité financière du registre d'entitlements.
- Aucun runtime, migration, Checkout, webhook ou changement de production n'est inclus.
- Aucun workflow n'était encore retourné pour le HEAD #1009 au moment du relevé ; aucune validation CI n'est présumée.

## 3. Fondations du dépôt présentes sur main

Les références consultées attestent déjà :
- Supabase Auth et profils existants.
- Workflows et orchestrateur de certains parcours ; le mode personal est proposé dans #1003.
- ops_durable_jobs : queue PostgreSQL durable at-least-once, lease/fencing, idempotence et DLQ.
- ops_events : flux d'événements Operations.
- Human Operations / Case Management.
- Observabilité et monitoring financier.
- Circuit breakers et Incident Engine.
- Canonical Financial Ledger, Settlement, Reconciliation et contrôles Risk/Economic Eligibility.
- Global Expansion Control Plane et règle des marchés fermés par défaut.
- Clients Next.js et Expo existants.

Ces fondations ne signifient pas que chaque nouvelle mission quotidienne a déjà un handler ou une preuve. La première intégration des missions personnelles à un handler dédié reste à construire.

## 4. Données de production / migrations

Inspection Supabase en lecture seule :
- Projet actif : PostgreSQL 17.
- L'historique de migrations de production consulté s'arrêtait à 20260929143513.
- 20261214150000_klyx_personal_mission_workflow.sql n'était pas présent dans l'historique de production lors de cet audit.
- 20261214160000_klyx_personal_mission_verified_completion.sql est uniquement dans la PR #1003.
- Aucune migration n'a été appliquée à la production pendant ce travail.

L'Advisor Supabase affichait des avertissements existants concernant des fonctions SECURITY DEFINER publiques accessibles à certains rôles et la protection des mots de passe compromis désactivée. C'est un chantier de sécurité séparé ; aucune révocation globale ou modification de production n'a été effectuée.

## 5. Cible non encore livrée ou non attestée

- Handler personal_provider_search avec allowlist et paramètres validés.
- Persistance d'artefacts privés de recherche, calcul de fingerprint et vérification de leur contenu.
- Worker mission dédié réutilisant ops_durable_jobs (pas une seconde queue).
- Parcours recherche → preuve durable → klyx_complete_personal_workflow → résultat visible.
- Catalogue d'outils complet avec schémas/permissions/coûts/preuves/support.
- Entitlements achat individuel 24 h, 100 utilisations, report, plafonds et portée profil/compte : spécifiés le 14 décembre 2026 ; runtime non implémenté.
- Trois abonnements Essential/Plus/Premium, cycles 28/336 jours, essai 48 h et quotas par outil : spécifiés ; runtime/Stripe TEST non implémentés.
- Prix du catalogue et quotas exacts des niveaux payants restent à définir après inventaire des outils et mesure COGS.
- Parcours complet de mémoire (inspection, édition, export, suppression, opt-out) validé de bout en bout.
- Dossier de mission complet et cohérent entre web/mobile.
- Desktop natif Windows/macOS.
- Design final appliqué et certifié sur appareils réels.
- Validation du positionnement par des utilisateurs réels.

## 5.1 Modèle commercial décidé — 14 décembre 2026

Les règles sont maintenant consignées dans le DECISION_REGISTER et le MASTER_BLUEPRINT de la branche documentaire dédiée. Elles ne sont pas encore des fonctions runtime.

- Free : 30 messages et 5 missions exécutées par profil sur 72 h ; mémoire de base.
- Achat individuel : 24 h après paiement confirmé, 100 usages par outil, compteur indépendant, débit après succès, report des utilisations restantes au réachat du même outil.
- Limites d'achat : 2 achats/24 h et 2 outils achetés actifs simultanément ; portée par profil en Free/Essential, par compte principal partagé en Plus/Premium.
- Abonnements : Essential, Plus, Premium ; accès à tous les outils ; quotas par outil croissants ; 28 jours par mois commercial et 336 jours par an ; annuel = 12 mensualités.
- Essai Essential : 48 h, une fois par compte, moyen de paiement requis.
- Prix : EUR de référence, conversion locale ; formule catalogue définie, montants non approuvés.
- Paiements : confirmation serveur requise ; remboursement confirmé = révocation immédiate ; historique et missions conservés.

**État vérifié :** aucun registre runtime d'entitlements/outils personnels ni parcours d'abonnement n'a été retrouvé dans les sources examinées. Aucune migration, route, table, Checkout TEST ou mutation production n'a été ajoutée ou exécutée dans cette évolution documentaire. Les migrations de la mission personnelle restent sur la PR #1003 et absentes de l'historique de production observé.

## 6. Prochain ordre de travail — deux chantiers coordonnés

Les évolutions produit et économique avancent en parallèle, en gardant les mêmes autorités backend.

### Chantier missions / assistant
1. Finaliser la revue et les contrôles requis du HEAD #1003 ; ses huit workflows principaux sont terminés en success sur `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`. Les deux certifications Stripe TEST spécialisées sont skipped, pas passées.
2. Implémenter le handler allowlist `personal_provider_search` sur le service de recherche prestataires déjà existant, en lecture seule.
3. Persister l'artefact de résultat privé, calculer `result_ref` et SHA-256, terminer le job durable et fournir la preuve typée à la RPC de clôture.
4. Compléter le dossier de mission et la reprise Web/mobile sur les contrats partagés.

### Chantier économique
1. Revoir l'ADR de #1009 et finaliser le modèle d'extension du ledger canonique, sans second ledger ni booking artificiel.
2. Disposer d'un clone local et d'un CLI Supabase cohérent avec le dépôt ; générer la migration via `supabase migration new`, puis tester dans PostgreSQL 17 isolé. Aucun schéma de production ne doit être modifié.
3. Concevoir les tables et RPC atomiques serveur-only pour achats confirmés, droits 24 h, crédits reportés, limites de concurrence, consommation après succès vérifié, abonnements et révocations.
4. Étendre le webhook Stripe existant et sa table d'idempotence ; aucun endpoint ni registre de webhooks supplémentaire.
5. Connecter les contrôles d'entitlement avant chaque handler d'outil et n'enregistrer le débit qu'après preuve de réussite.
6. Ajouter les scénarios Stripe TEST : replay, hors ordre, paiement en attente/échoué, expiration, remboursement, essai, renouvellement, annulation et changement de formule.

### Dépendances et gates
- #1007, #1008 et #1009 sont empilées sur #1003 ; #1009 est empilée sur #1008. Ne pas fusionner dans le désordre.
- #1004 et #1005 ont une base SHA obsolète par rapport au HEAD actuel #1003 ; les réaligner avant toute fusion.
- #1007, #1008 et #1009 n'avaient pas de workflows retournés pour leurs HEAD exacts lors du dernier relevé. Ne présumer aucun succès CI.
- Les prix, quotas payants exacts, la taxonomie initiale du catalogue et le traitement d'un job déjà en cours à l'expiration restent ouverts.
- Les migrations commerciales et celles de mission ne sont pas appliquées à Supabase production.
- Aucun test local n'a été exécuté dans cette tâche : commits effectués via GitHub uniquement.

## 7. Sécurité et production

- Aucune PR #1003 à #1009 n'est fusionnée au moment de la vérification.
- Aucun déploiement production provoqué par ces changements.
- Les deux migrations du mode personnel restent non appliquées à Supabase production.
- Aucun achat, paiement, remboursement ou action externe effectué.
- Stripe LIVE reste soumis à docs/KLYX_FINANCIAL_LIVE_AUTHORITY.md et docs/KLYX_LIVE_READINESS_GATE.md ; aucun changement n'a été effectué.
- Ne jamais traiter les jobs skipped, cancelled, queued, pending ou les captures visuelles échouées comme des preuves vertes.

## 8. Vérification locale obligatoire pour les futurs changements de code

À exécuter dans le clone local exact de la branche concernée, après installation des dépendances :

~~~powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
~~~

Ajouter les tests E2E, UX visuels, sécurité, migration isolée, performance ou Stripe TEST pertinents. Les résultats d'une branche ne sont pas transposables à une autre SHA.

Aucun test local n'a été exécuté pendant la tâche présente : les changements ont été committés via GitHub et la CI du SHA exact reste l'autorité de validation.
