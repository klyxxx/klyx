# KLYX — REQUIREMENTS TRACEABILITY

> Registre initial v1.1 — 14 décembre 2026.
> Il relie le résultat attendu à une condition testable et à l'état réel. Il ne transforme pas les exigences en fonctions déjà livrées.

**Statuts :** SPECIFIED = défini ; IN_PROGRESS = implémentation en cours ; IMPLEMENTED = code observé ; VERIFIED = preuve de test ; OPEN = pas encore livré ; BLOCKED = dépendance ou résultat négatif.

## 1. Mission et conversation

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-MSN-001 | Créer une mission depuis le langage naturel | Objectif conservé et lié au compte/profil authentifié. | Tests API/intégration de propriété. | IN_PROGRESS — PR #1003 |
| KLYX-MSN-002 | Comprendre l'intention et contraintes | Objectif, contraintes et manques structurés ; incertitude explicitée. | Tests intent et cas ambigus. | SPECIFIED |
| KLYX-MSN-003 | Produire un plan modifiable | Étapes et dépendances visibles ; utilisateur peut modifier/refuser. | Tests transitions + E2E plan. | IN_PROGRESS — PR #1003 |
| KLYX-MSN-004 | Persister la mission | Fermeture/rechargement ne perd pas le workflow. | Test continuité/reprise. | IN_PROGRESS — PR #1003 |
| KLYX-MSN-005 | Reprendre sur web | Dossier et contexte rechargés serveur. | E2E refresh/reprise. | OPEN |
| KLYX-MSN-006 | Reprendre sur mobile | Liste isolée par compte/profil ; reprise sécurisée. | CI mobile + test appareil réel. | IN_PROGRESS — PR #1004 réalignée ; CI du nouveau SHA en attente |
| KLYX-MSN-007 | Continuité inter-plateformes | Même mission, statut, résultat et autorisations sur web/mobile. | E2E cross-platform. | OPEN |
| KLYX-MSN-008 | Afficher statuts canoniques | L'interface traduit les statuts sans les inventer. | Tests contrat et UI. | SPECIFIED |
| KLYX-MSN-009 | Pause/reprise/annulation | L'arrêt ne prétend pas annuler un effet déjà commis. | Tests transitions/effets partiels. | SPECIFIED |
| KLYX-MSN-010 | Séparer mission et conversation | Mission accessible avec dossier même si conversation change. | Contrats relation/reprise. | SPECIFIED |
| KLYX-MSN-011 | Clôture uniquement sur preuve | La transition ordinaire ne peut pas fermer une mission personnelle ; la clôture exige un reçu serveur lié à un job durable réussi, même compte, même mission et même résultat. | Tests SQL/API : job absent/non réussi, compte différent, mission différente, result_ref différent, reçu mal formé, replay contradictoire, version conflit. | IN_PROGRESS — migration/RPC et tests de contrat dans #1003 ; CI sur HEAD exact en cours |

## 2. Outils et exécution

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-TOL-001 | Registre d'outils typé | Tout outil activé a schéma I/O, handler allowlist, risques, coûts, preuves et support. | Tests validation registre. | OPEN |
| KLYX-TOL-002 | Pas de dispatch arbitraire LLM | Nom du handler jamais fourni directement par prompt. | Test statique/contrat de dispatch fermé. | SPECIFIED |
| KLYX-TOL-003 | Première capacité lecture seule | Recherche/comparaison fournit sources, date, prix/conditions et limites vérifiables. | Tests intégration et preuve. | HYPOTHESIS — OPEN |
| KLYX-TOL-004 | Quota/budget par action | Prévision coût avant action ; refus contrôlé si plafond atteint. | Tests budget/concurrence. | OPEN |
| KLYX-TOL-005 | Idempotence | Même clé/fingerprint ne crée pas doublon ; clé réutilisée avec payload différent échoue. | Tests race/idempotence. | Infrastructure EXISTANTE ; intégration outil OPEN |
| KLYX-TOL-006 | Reprise durable | Worker expiré ne finalise pas ; retry/DLQ bornés. | Tests lease/fencing/reaper. | Infrastructure EXISTANTE ; handlers mission OPEN |
| KLYX-TOL-007 | Vérification des effets | Résultat prouvé par référence externe/canonique ou humain. | Tests preuve manquante/contradictoire. | Contrat de clôture défini ; handler et preuve réelle OPEN |
| KLYX-TOL-008 | Gestion de l'incertitude | État incertain devient blocked/partial/review, pas completed. | Tests timeout après effet. | SPECIFIED |
| KLYX-TOL-009 | Human Operations | Cas référence une ressource canonique sans copier tout son payload. | Tests permissions/liens. | Infrastructure EXISTANTE |
| KLYX-TOL-010 | Handler initial de recherche prestataires | Handler allowlist personal_provider_search consomme filtres validés, appelle la recherche interne publique, persiste un artefact privé, termine un job et retourne une preuve liée à ce job. | Tests de filtre, isolation, artifact ownership, hash, idempotence, retry, lease et preuve. | OPEN — contrat de clôture prêt dans #1003 ; handler non implémenté |

## 3. Permissions, sécurité et données

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-SEC-001 | Authentification obligatoire | Toute lecture/mutation mission associée à session valide. | Tests 401/session invalide. | Infrastructure EXISTANTE |
| KLYX-SEC-002 | Isolation compte/profil | Compte ne lit ni n'agit sur mission d'un autre. | Tests négatifs multi-compte/profil. | PR #1004 ajoute un contrat |
| KLYX-SEC-003 | RLS / server-only | Pas d'accès navigateur aux tables server-only. | Registry RLS + tests statiques/DB. | Infrastructure EXISTANTE |
| KLYX-SEC-004 | Confirmation actions risquées | Pas de publication, réservation, achat, envoi ou paiement sans approbation. | Tests refus et approbation. | Invariant EXISTANT |
| KLYX-SEC-005 | Permissions réévaluées | Retrait permission/compte/profil bloque l'action suivante. | Tests permission stale. | SPECIFIED |
| KLYX-SEC-006 | Secrets exclus des logs/jobs | Aucun token/clé/payload sensible brut dans jobs ou analytics. | Secret scan + assertions payload. | Politique EXISTANTE |
| KLYX-SEC-007 | Minimisation des données | Champs limités à finalité ; référence préférée à copie. | Tests response allowlist / revue. | PR #1004 limite les réponses |
| KLYX-SEC-008 | Contrôle de mémoire | L'utilisateur inspecte, corrige, exporte, désactive ou supprime selon règles. | E2E consent + test delete/export. | OPEN |
| KLYX-SEC-009 | Rétention par classe | Durées et exceptions définies et visibles. | Revue juridique + test purge. | À DÉCIDER |
| KLYX-SEC-010 | Analytics minimisées | Pas de texte libre, email, identifiants paiement ou métier en propriétés. | Tests schéma/allowlist. | Politique EXISTANTE |

## 3.5 Inventaire, cycle de vie et nettoyage des données

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-DAT-001 | Inventaire des données | Chaque dataset/champ important a une autorité, une finalité, une classification, un lecteur, une durée et un propriétaire. | Data inventory versionné et revue des dépendances. | OPEN |
| KLYX-DAT-002 | Élimination des copies inutiles | Les systèmes gardent des références plutôt que des copies complètes lorsque cela suffit. | Revue des schémas, API, jobs et tests de non-régression. | SPECIFIED |
| KLYX-DAT-003 | Nettoyage des doublons/orphelins | Les données supprimables sont identifiées par dry-run, scope compte/profil, idempotence et preuve de résultat. | Tests dry-run, concurrence, reprise et restauration. | OPEN |
| KLYX-DAT-004 | Rétention par classe | Chaque classe a durée/événement de départ et exceptions justifiés avant purge. | Revue sécurité/juridique et tests d'expiration. | À DÉCIDER |
| KLYX-DAT-005 | Droits sur les données | Export, correction, suppression et éventuels holds respectent autorisation et règles applicables. | E2E par compte et tests d'accès interdit. | OPEN |
| KLYX-DAT-006 | Minimisation analytics/logs | Pas de texte libre, secret, email, identifiant financier ou payload métier inutile. | Tests allowlist/secret scan et inspection des événements. | Politique EXISTANTE, couverture à auditer |
| KLYX-DAT-007 | Champs internes masqués | Une donnée de backend n'est renvoyée à l'UI que si elle est nécessaire et explicitement allowlistée. | Contrats API allowlist et tests snapshot des réponses. | SPECIFIED |
| KLYX-DAT-008 | Purges contrôlées | Aucune purge destructive sans dry-run, mesure, idempotence, audit et stratégie de reprise. | Tests de purge isolée et revue de migration. | SPECIFIED |

## 4. Entitlements et revenus

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-BIL-001 | Achat unique d'un outil 24 h | Accès individuel, non-renouvelable automatiquement. | E2E achat TEST sans abonnement. | OPEN |
| KLYX-BIL-002 | Départ après paiement confirmé | Horodatage serveur ; aucun entitlement avant paiement vérifié. | Tests pending/success/failure/unknown. | OPEN |
| KLYX-BIL-003 | Expiration serveur | Chaque action vérifie l'expiration côté serveur. | Tests limites temporelles/fuseaux. | OPEN |
| KLYX-BIL-004 | Quota explicite | Quota/plafond affiché avant paiement et imposé serveur. | Tests épuisement/concurrence. | OPEN |
| KLYX-BIL-005 | Conservation résultats | Résultats livrés restent accessibles selon rétention après expiration. | E2E accès post-expiration. | OPEN |
| KLYX-BIL-006 | Mission active à expiration | État conservé ; nouvelles actions payantes bloquées jusqu'à nouvel accès. | Tests job actif/expiry/recovery. | OPEN |
| KLYX-BIL-007 | Abonnement facultatif | Renouvellement, annulation et limites transparents. | E2E billing/résiliation. | OPEN |
| KLYX-BIL-008 | Prix basés sur COGS | Coûts réels et disposition à payer mesurés avant fixation. | Rapport unit economics. | OPEN |
| KLYX-BIL-009 | Remboursement/contestation | Entitlement et mission traités selon politique explicite. | Tests refunds/disputes/webhook replay. | À DÉCIDER |

## 5. Résultat, fichiers et UI

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-RES-001 | Dossier résultat | Objectif, plan, étapes, preuves, coûts et reste à faire visibles. | E2E complet/partiel. | SPECIFIED |
| KLYX-RES-002 | Documents téléchargeables | Lien sûr, ownership vérifié et expiration si nécessaire. | Tests ownership/expiry. | OPEN |
| KLYX-RES-003 | Sources datées | Résultats externes portent provenance et horodatage. | Tests source/provenance. | OPEN |
| KLYX-RES-004 | Aucun faux succès | Aucun « vérifié » si preuve absente ou contradictoire. | Test non-régression. | SPECIFIED |
| KLYX-UI-001 | Navigation fonctionnelle claire | Conversation, missions, outils, documents, notifications et profil accessibles. | Test parcours complet. | SPECIFIED |
| KLYX-UI-002 | Interface non technique | Aucun payload, stack trace, token ou ID interne visible. | Visual/accessibility review. | SPECIFIED |
| KLYX-UI-003 | Responsive web/mobile | Tâches principales réalisables sur chaque surface. | Playwright + appareils réels. | OPEN |
| KLYX-UI-004 | Design final différé | Design system final après validation parcours/états. | UX/visual certification. | DÉCIDÉ — planifié |

## 6. Marchés et opérations

| ID | Exigence | Critère d'acceptation | Preuve/test attendu | État |
|---|---|---|---|---|
| KLYX-MKT-001 | Marché ouvert par preuves | Devise seule jamais suffisante ; pays fermé par défaut. | Tests readiness/control plane. | Politique EXISTANTE |
| KLYX-MKT-002 | Catégories soumises règles locales | Activité, licences, KYC, fiscalité et paiements vérifiés. | Evidence checklist datée. | SPECIFIED |
| KLYX-OPS-001 | Incidents / circuit breakers | Incident n'altère pas vérité domaine. | Tests incident controls. | Infrastructure EXISTANTE |
| KLYX-OPS-002 | DLQ et cas humains | Pas de redrive auto ; redrive explicite et idempotent. | Tests Human Ops/redrive. | Infrastructure EXISTANTE |
| KLYX-OPS-003 | Observabilité sans donnée privée | Mesures corrélées, payload minimisé. | Tests allowlist/dashboard. | Politique EXISTANTE |
| KLYX-OPS-004 | Disaster recovery | Backup/restore et DR avec preuve sur SHA. | Certification DR exacte. | Infrastructure EXISTANTE |

## 7. Gates de release

| ID | Gate | Condition |
|---|---|---|
| KLYX-REL-001 | Tests code | Tests unitaires, contrats et intégration pertinents verts sur SHA exact. |
| KLYX-REL-002 | TypeScript/build | Vérifications TypeScript et build production verts. |
| KLYX-REL-003 | Browser E2E | Scénarios fonctionnels sur le SHA de la PR verts. |
| KLYX-REL-004 | UX visuelle | Snapshots cohérents ; différence examinée, pas acceptée automatiquement. |
| KLYX-REL-005 | Sécurité | Scan secret, RLS, frontières server/client et tests d'autorisation verts. |
| KLYX-REL-006 | Paiements | Tests Stripe TEST dédiés requis pour toute affirmation financière. |
| KLYX-REL-007 | Migrations | Plan, ordre, rollback, compatibilité et environnement vérifiés ; pas d'application production automatique. |
| KLYX-REL-008 | Production | Déploiement et LIVE séparés avec exact SHA et preuves readiness. |
| KLYX-REL-009 | Documentation | État, décisions, exigences et PR mis à jour avec la preuve. |

## 8. Convention de mise à jour

Une exigence n'est VERIFIED qu'avec lien PR/commit et test/preuve reproductible. Les tests skipped, cancelled, queued ou sans preuve ne sont jamais marqués passés. Une maquette ne donne pas l'état IMPLEMENTED. Tout blocage est décrit et réévalué après nouveau run. Supprimer une exigence exige une entrée DECISION_REGISTER et une raison.

Dernière mise à jour : 14 décembre 2026.
