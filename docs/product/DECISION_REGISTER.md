# KLYX — DECISION REGISTER

> Registre des décisions structurantes. Dernière revue : 14 décembre 2026. Décisions commerciales du fondateur intégrées le 14 décembre 2026 ; montants du catalogue et valeurs exactes des quotas payants non approuvés.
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
| KDX-018 | Achat individuel d'un outil | DÉCIDÉ | Prix propre par outil ; paiement serveur confirmé ; 24 h d'accès ; 100 utilisations par achat ; compteur indépendant par outil ; utilisation débitée seulement après succès vérifié ; solde non consommé reporté au prochain achat du même outil ; aucun renouvellement automatique. | Entitlement vérifié côté serveur à chaque action ; report et consommation atomiques/idempotents. |
| KDX-019 | Quotas d'outil | DÉCIDÉ | 100 utilisations par achat individuel ; quotas indépendants par outil ; solde reportable lors du réachat du même outil ; quotas d'abonnement par outil et réinitialisés tous les 28 jours. | Les quotas exacts Essential/Plus/Premium restent à définir à partir des COGS et capacités réelles. |
| KDX-020 | Abonnements | DÉCIDÉ | Trois niveaux Essential, Plus, Premium ; les trois donnent accès à tous les outils ; quotas/capacités croissants ; mensuel 28 jours ; annuel 336 jours, sans remise ; renouvellement automatique ; essai Essential 48 h une seule fois par compte principal avec moyen de paiement. | Valeurs exactes des quotas et capacités à mesurer avant commercialisation ; consentement de conversion d'essai explicite. |
| KDX-021 | Politique de prix | DÉCIDÉ / MONTANTS À DÉFINIR | Prix mensuel abonnement = somme des prix équivalents 28 jours de tous les outils ; équivalent d'un outil = prix 24 h × 28 ; prix de référence EUR ; même grille mondiale avec conversion locale ; annuel = 12 × mensuel. | Inventaire d'outils, COGS, frais, taxes, support, fraude et marge à mesurer avant publication des montants. |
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
| KDX-034 | Remboursement et entitlement | DÉCIDÉ | Un remboursement confirmé révoque immédiatement le droit lié au paiement remboursé ; les crédits issus de l'achat remboursé sont annulés ; la réconciliation fournisseur reste obligatoire. | Traiter séparément remboursement partiel, contestation, replay webhook et job déjà commencé ; tests d'intégration Stripe TEST requis. |
| KDX-035 | Expiration avec job en cours | À DÉCIDER | L'accès expiré bloque toute nouvelle action payante ; le dossier et les résultats restent conservés selon rétention. | Politique de poursuite/arrêt d'un job déjà commencé à formaliser avant activation commerciale. |
| KDX-036 | Desktop framework | À DÉCIDER | Tauri est une piste, pas un choix final. | Évaluation technique et distribution Windows/macOS. |
| KDX-037 | Taxonomie des outils | À DÉCIDER | Familles et contrats décrits ; catalogue initial exact non figé. | Prioriser selon usage réel, coût, preuve et support. |
| KDX-038 | Zones de lancement | À DÉCIDER | Bruxelles/Belgique historiquement ciblée ; ouverture doit être vérifiée par preuves actuelles. | Utiliser Market Readiness, pas les anciens documents comme autorisation. |
| KDX-039 | Quotas gratuits | DÉCIDÉ | Free : 30 messages et 5 missions exécutées par profil et période de 72 h ; mémoire de base ; pas de report ; l'utilisateur peut attendre, acheter un outil ou s'abonner après épuisement. | Quotas visibles ; réinitialisation serveur ; ajustement ultérieur uniquement sur métriques et coûts. |
| KDX-040 | Portée et limites d'achat | DÉCIDÉ | Free et Essential : achats individuels et droits par profil ; maximum 2 achats sur une période glissante de 24 h et maximum 2 outils achetés actifs simultanément par profil. Plus et Premium : droits partagés au niveau du compte principal entre ses profils ; limites individuelles de 2 achats/24 h et 2 outils actifs au niveau compte. Les droits inclus d'abonnement couvrent tout le catalogue et ne sont pas limités à deux outils. | Tests multi-profils, concurrence, changement d'offre et isolation compte/profil. |
| KDX-041 | Périodes commerciales | DÉCIDÉ | Un mois commercial = 28 jours ; un an commercial = 12 périodes de 28 jours = 336 jours ; quotas d'abonnement réinitialisés tous les 28 jours, même avec paiement annuel. | Distinguer ces durées des mois/années civils dans les écrans, factures et contrats. |
| KDX-042 | Prix internationaux | DÉCIDÉ | EUR est la devise de référence ; même grille tarifaire mondiale, convertie dans la devise de présentation/paiement du client. | Disponibilité du paiement et ouverture du marché restent contrôlées séparément ; aucune disponibilité mondiale n'est présumée. |
| KDX-043 | Essai et résiliation | DÉCIDÉ | Essai Essential de 48 h une fois par compte principal, moyen de paiement requis, conversion automatique en abonnement payant à la fin de l'essai sauf annulation préalable ; annulation arrête le prochain renouvellement et conserve les droits jusqu'à fin de période payée. | Parcours d'essai, notifications préalables, annulation et conversion à tester en Stripe TEST. |
| KDX-044 | Comptage d'utilisation | DÉCIDÉ | Une utilisation n'est déduite qu'après réussite vérifiée de l'outil ; les échecs n'épuisent pas le quota. | Déduction atomique, idempotente, liée à la preuve/résultat canonique. |
| KDX-045 | Changement d'abonnement | DÉCIDÉ | Montée en gamme immédiate ; descente en gamme au prochain renouvellement. | Calcul du prorata et affichage du montant dû à valider avec les comportements Stripe TEST avant commercialisation. |

## Règles de modification

1. Ajouter une entrée lorsqu'un choix change un invariant ou une dépendance.
2. Ne pas transformer une hypothèse en décision sans preuve utilisateur ou technique.
3. Consigner date, source, impact et PR associée dans les évolutions futures.
4. Garder les décisions rejetées avec leur raison.
5. Toute décision concernant données, argent, sécurité ou conformité exige une revue dédiée.

Dernière revue : 14 décembre 2026.
