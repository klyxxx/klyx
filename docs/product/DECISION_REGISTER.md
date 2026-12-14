# KLYX — DECISION REGISTER

> Registre des décisions structurantes. Dernière revue : 14 décembre 2026.
> Ajouter ou mettre à jour une entrée lorsqu'un choix change un invariant ou une dépendance ; ne pas effacer l'historique.

**Statuts :** DÉCIDÉ = règle adoptée ; HYPOTHÈSE = à tester ; À DÉCIDER = choix non validé ; EN ATTENTE = preuve/dépendance ; REJETÉ = option écartée.

| ID | Sujet | Statut | Décision / position actuelle | Impact / condition de révision |
|---|---|---|---|---|
| KDX-001 | Positionnement cible | DÉCIDÉ | KLYX évolue vers une plateforme personnelle d'exécution de missions quotidiennes. | Mission → résultat vérifié, pas chatbot seul. |
| KDX-002 | Relation au marketplace | DÉCIDÉ | Préserver le marketplace et ses domaines existants ; les missions les orchestrent sans les remplacer. | Booking, offres, paiements, ledger, settlement et prestataires gardent leur autorité. |
| KDX-003 | Stratégie technique | DÉCIDÉ | Étendre les clients et autorités existants ; ne pas réécrire le produit. | Justifier tout nouveau moteur par un besoin non couvert. |
| KDX-004 | Plateformes | DÉCIDÉ | Web Next.js et mobile Expo partagent compte, backend, missions et résultats. | Parité fonctionnelle avec adaptation UI par appareil. |
| KDX-005 | Desktop natif | À DÉCIDER | Évaluer Tauri après stabilisation des contrats ; app desktop native non attestée. | Comparer coût, distribution, sécurité et maintenance Windows/macOS. |
| KDX-006 | Interface conversationnelle | DÉCIDÉ | L'utilisateur décrit un objectif ; KLYX sélectionne les capacités adaptées. | L'utilisateur ne connaît pas le catalogue technique. |
| KDX-007 | Direction visuelle | DÉCIDÉ / PROVISOIRE | Direction claire noir/blanc/bleu #2563EB, peu de cartes, conversation centrale, sans violet. | Maquettes exploratoires ; design final après construction et tests. |
| KDX-008 | Premier point d'entrée commercial | HYPOTHÈSE | Recherche/comparaison lecture seule candidate à la première capacité externe. | Tester compréhension, utilité, répétition, coût et disposition à payer. |
| KDX-009 | Missions et réservations | DÉCIDÉ | Mission personnelle distincte d'une réservation. | Ne pas mélanger statuts ni autorités. |
| KDX-010 | Statuts de mission | DÉCIDÉ | draft, waiting_for_input, waiting_for_approval, queued, in_progress, verification, completed, partial, blocked, failed, cancelled. | Transitions par machine serveur versionnée. |
| KDX-011 | Définition du succès | DÉCIDÉ | Mission completed seulement après preuve attendue. | Une réponse IA ou fin de job ne suffit pas. |
| KDX-012 | Rôle du LLM | DÉCIDÉ | Le LLM comprend, reformule et propose ; il ne possède ni vérité métier ni permissions. | Actions par handlers typés et autorités déterministes. |
| KDX-013 | Actions sensibles | DÉCIDÉ | Confirmation explicite avant engagement transactionnel, financier, juridique ou irréversible. | Confirmation sur l'effet exact, bénéficiaire et conditions. |
| KDX-014 | Autorisation de base | DÉCIDÉ | automaticExecutionAllowed = false pour effets transactionnels non préautorisés. | Lectures/préparations à faible risque autorisées dans le périmètre validé. |
| KDX-015 | Exécution asynchrone | DÉCIDÉ | Réutiliser ops_durable_jobs, at-least-once, idempotence métier et lease fencing. | Pas de deuxième queue ni de promesse exactly-once. |
| KDX-016 | Audit opérationnel | DÉCIDÉ | Réutiliser ops_events, Human Operations et Incident Engine. | Pas de second journal universel ni système de cas parallèle. |
| KDX-017 | Ledger et paiements | DÉCIDÉ | Ledger canonique et Settlement restent les autorités financières ; Stripe reste intégré aux domaines dédiés. | Pas de mutation financière générique depuis une mission. |
| KDX-018 | Outil acheté 24 h | DÉCIDÉ | Achat ponctuel sans renouvellement automatique, valable 24 h après paiement confirmé serveur. | Entitlement vérifié à chaque action ; durée ≠ illimité. |
| KDX-019 | Quotas d'outil | DÉCIDÉ | Chaque accès payant a quotas/plafonds explicités avant paiement. | À calculer selon les coûts réels. |
| KDX-020 | Abonnement | DÉCIDÉ | Abonnement facultatif pour accès continu aux outils inclus, avec limites transparentes. | Pas obligatoire pour achat individuel ; prix à décider. |
| KDX-021 | Politique de prix | À DÉCIDER | Aucun prix n'est approuvé par le blueprint. | Mesurer COGS, support/risque, marges et willingness-to-pay. |
| KDX-022 | Dépenses de développement | DÉCIDÉ | Zéro euro n'est plus une contrainte absolue ; dépenses possibles si justifiées et plafonnées. | Aucun abonnement, upgrade, dépassement ou engagement récurrent silencieux. |
| KDX-023 | Mémoire personnelle | DÉCIDÉ / DÉTAIL À DÉFINIR | Réutiliser le système existant sous contrôle de l'utilisateur. | Définir inspection, édition, export, suppression, opt-out, provenance et rétention. |
| KDX-024 | Minimisation des données | DÉCIDÉ | Conserver seulement les données utiles à une finalité définie ; limiter doublons et copies. | Ne pas purger les preuves légales, sécurité ou financières sans analyse. |
| KDX-025 | Données cachées | DÉCIDÉ | Les données techniques restent hors UI mais doivent être gouvernées, limitées et auditées. | Hidden ≠ untracked ; supprimer les champs orphelins après analyse. |
| KDX-026 | Marchés | DÉCIDÉ | Support de devise ne signifie pas autorisation commerciale ; marchés fermés par défaut. | Preuves pays, paiements, KYC, fiscalité, activités et opérations. |
| KDX-027 | Validation du marché | HYPOTHÈSE | Tester une capacité à la fois avec utilisateurs réels et métriques réelles. | Ne pas confondre simulation et activité réelle. |
| KDX-028 | Pilote local de services | EN ATTENTE | Le dépôt contient un plan pilote Bruxelles/Anneessens, montage de meubles, cohorte plafonnée. | Ne pas présenter le pilote comme exécuté ni le confondre avec validation du positionnement. |
| KDX-029 | Stripe LIVE | DÉCIDÉ | Stripe LIVE reste DISABLED jusqu'aux gates exactes et activation explicite. | PR documentaire ne change pas cette autorité. |
| KDX-030 | Ordre de construction | DÉCIDÉ | Construire les fonctions, vérifier leur comportement et les données, puis figer le design visuel final. | UX structurelle testée pendant construction ; polish ensuite. |
| KDX-031 | Maquettes générées | DÉCIDÉ | Les maquettes exploratoires ne sont pas des spécifications contractuelles. | Textes, chiffres, offres et statuts d'image ne sont pas prix/fonctions approuvés. |
| KDX-032 | Source de vérité documentaire | DÉCIDÉ | Blueprint + décisions + état + traçabilité constituent les références canoniques. | Anciens packs restent des points d'entrée compatibilité/historique. |
| KDX-033 | Suppression de données | À DÉCIDER | Définir des durées par classe et exceptions légales avant lancement. | Revue juridique et sécurité nécessaire ; pas de durée universelle inventée. |
| KDX-034 | Remboursement et entitlement | À DÉCIDER | Comportement d'accès après remboursement/contestation non spécifié. | Définir règles, preuve, notification et job déjà engagé. |
| KDX-035 | Expiration avec job en cours | À DÉCIDER | Dossier reste reprenable ; politique de poursuite/arrêt des jobs engagés à formaliser. | Éviter effet partiel non signalé ou facturation double. |
| KDX-036 | Desktop framework | À DÉCIDER | Tauri est une piste, pas un choix final. | Évaluation technique et distribution Windows/macOS. |
| KDX-037 | Taxonomie des outils | À DÉCIDER | Familles et contrats décrits ; catalogue initial exact non figé. | Prioriser selon usage réel, coût, preuve et support. |
| KDX-038 | Zones de lancement | À DÉCIDER | Bruxelles/Belgique historiquement ciblée ; ouverture doit être vérifiée par preuves actuelles. | Utiliser Market Readiness, pas les anciens documents comme autorisation. |

## Règles de modification

1. Ajouter une entrée lorsqu'un choix change un invariant ou une dépendance.
2. Ne pas transformer une hypothèse en décision sans preuve utilisateur ou technique.
3. Consigner date, source, impact et PR associée dans les évolutions futures.
4. Garder les décisions rejetées avec leur raison.
5. Toute décision concernant données, argent, sécurité ou conformité exige une revue dédiée.

Dernière revue : 14 décembre 2026.
