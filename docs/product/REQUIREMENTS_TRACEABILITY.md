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
| KLYX-BIL-001 | Achat individuel d'un outil 24 h | Achat ponctuel sans renouvellement automatique ; 24 h calculées depuis la confirmation paiement serveur. | Stripe TEST E2E ; tests paid/pending/failed/expired/unknown et bornes temporelles. | SPECIFIED — runtime OPEN |
| KLYX-BIL-002 | Confirmation serveur du paiement | Aucun droit ni crédit avant paiement réellement confirmé ; webhook signé, revendiqué et idempotent. | Replay webhook, signature invalide, événements hors ordre, paiement asynchrone et réconciliation. | SPECIFIED — runtime OPEN |
| KLYX-BIL-003 | Expiration côté serveur | Chaque exécution vérifie la fenêtre 24 h côté serveur, indépendamment de l'état UI. | Tests horloge, fuseaux, expiration simultanée et bypass client. | SPECIFIED — runtime OPEN |
| KLYX-BIL-004 | Quota individuel et compteur par outil | Chaque achat crédite 100 utilisations sur le seul outil concerné ; déduction seulement après succès vérifié. | Tests 100e/101e utilisation, indépendance de deux outils, échec sans débit, succès, retries et concurrence. | SPECIFIED — runtime OPEN |
| KLYX-BIL-005 | Report des utilisations individuelles | Le solde non consommé est ajouté aux 100 utilisations lors du prochain achat du même outil ; pas de dépense sans accès actif. | Tests d'addition, réachat pendant/après expiration, doublon webhook et absence de double crédit. | SPECIFIED — runtime OPEN |
| KLYX-BIL-006 | Limites d'achat individuel | Maximum 2 achats dans une fenêtre glissante de 24 h et maximum 2 outils achetés actifs simultanément, dans la portée profil/compte applicable. | Tests de frontière, transactions concurrentes et deux profils partageant Plus/Premium. | SPECIFIED — runtime OPEN |
| KLYX-BIL-007 | Portée Free/Essential vs Plus/Premium | Free et Essential : entitlements et compteurs par profil. Plus et Premium : entitlements partagés au niveau du compte principal. | Tests multi-profils, isolement entre comptes, passage Essential→Plus, retour vers Free/Essential. | SPECIFIED — runtime OPEN |
| KLYX-BIL-008 | Abonnements trois niveaux | Essential, Plus et Premium incluent tout le catalogue ; limites d'usage distinctes par outil et croissantes par formule. | Contrats de plans, tests d'entitlement pour chaque outil et tests de quotas indépendants. | SPECIFIED — valeurs exactes OPEN |
| KLYX-BIL-009 | Abonnement facultatif et facturation | Renouvellement automatique ; période de 28 jours ; annuel = 336 jours et 12 périodes de quota de 28 jours. Annuel sans remise. | Stripe TEST : création, renouvellement, échec, récupération, résiliation, prorata et 28e/29e jour. | SPECIFIED — runtime OPEN |
| KLYX-BIL-010 | Quotas gratuits | 30 messages et 5 missions exécutées par profil sur 72 h ; mémoire de base ; pas de report. | Tests compteur profil, reset à 72 h, limite exacte, changement de profil et absence de report. | SPECIFIED — runtime OPEN |
| KLYX-BIL-011 | Parcours d'essai Essential | Essai de 48 h une fois par compte principal, moyen de paiement requis ; conversion payante automatique si non annulé. | Stripe TEST : profil multiple, tentative de second essai, annulation avant échéance, conversion et paiement échoué. | SPECIFIED — runtime OPEN |
| KLYX-BIL-012 | Annulation et conservation | Annulation stoppe le renouvellement ; accès maintenu jusqu'à la fin de la période payée ; missions, historique et résultats restent conservés selon rétention. | E2E annulation, fin de cycle, lecture des résultats et interdiction des nouvelles actions payantes. | SPECIFIED — runtime OPEN |
| KLYX-BIL-013 | Remboursement et révocation | Remboursement confirmé révoque immédiatement l'accès relatif au paiement ; crédits issus du paiement remboursé annulés. | Tests remboursement total/partiel, événements dupliqués/hors ordre, contestation et réconciliation. | SPECIFIED — runtime OPEN |
| KLYX-BIL-014 | Prix du catalogue | Chaque outil a son prix 24 h ; prix mensuel équivalent = prix 24 h × 28 ; prix abonnement mensuel = somme des équivalents de tous les outils. | Tests calculs en unités monétaires mineures, arrondis, devises et total catalogue. | SPECIFIED — montants OPEN |
| KLYX-BIL-015 | Devises | EUR comme référence, même grille mondiale convertie dans la devise du client ; ouverture de marché séparée. | Tests conversion, arrondis, transparence Checkout et refus d'un marché non ouvert. | SPECIFIED — runtime OPEN |
| KLYX-BIL-016 | Montée/descente de formule | Mise à niveau immédiate ; rétrogradation au prochain renouvellement. | Tests Stripe TEST sur dates d'effet, prorata, changement concurrent et rollback webhook. | SPECIFIED — runtime OPEN |
| KLYX-BIL-017 | Jobs à l'expiration | L'état du dossier est conservé et aucune nouvelle action payante ne démarre sans droit valide. La poursuite d'un job déjà commencé reste à décider. | Tests job actif au moment de l'expiration, timeout, résultat tardif, arrêt, réconciliation et absence de double débit. | PARTIELLEMENT SPÉCIFIÉ — politique job à décider |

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

Dernière mise à jour : 14 décembre 2026 — modèle commercial validé en décision fondateur ; toutes les exigences de facturation restent non implémentées tant que les tests runtime/Stripe TEST ne prouvent pas le comportement.
