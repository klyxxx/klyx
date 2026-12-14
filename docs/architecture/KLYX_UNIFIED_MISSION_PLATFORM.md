# KLYX — Evolution vers la plateforme de missions personnelles

Status: proposed implementation architecture
Branch: `feat/unified-mission-platform-foundation`

## Décision produit

KLYX évolue d'une plateforme principalement orientée services / réservations vers un assistant d'exécution de missions du quotidien.

L'utilisateur exprime un résultat attendu. KLYX :
1. comprend l'objectif et les contraintes ;
2. propose un plan court et vérifiable ;
3. sélectionne les outils nécessaires ;
4. demande les autorisations requises ;
5. exécute les étapes compatibles avec ces autorisations ;
6. vérifie les résultats ;
7. conserve l'état de la mission pour la reprendre depuis mobile, web ou desktop.

Le modèle est une hypothèse produit à valider avec des utilisateurs. Il ne faut pas présenter l'adoption ou la volonté de payer comme déjà démontrées.

## Règle d'architecture : étendre, ne pas remplacer

Réutiliser les autorités existantes :
- Supabase Auth et profils pour l'identité ;
- les préférences et la mémoire existantes, avec leurs contrôles de consentement ;
- `ops_durable_jobs` pour l'exécution durable, les leases, l'idempotence, les retries et la DLQ ;
- `ops_events` pour la corrélation et l'audit opérationnel ;
- Human Operations pour les cas nécessitant une intervention ;
- les contrôles Operations et le moteur d'incidents pour les blocages opérationnels ;
- Stripe et le ledger canonique pour les mutations financières existantes ;
- les clients Next.js et Expo existants.

Ne pas créer une deuxième queue, un deuxième ledger, une deuxième autorité d'identité ou une deuxième mémoire utilisateur.

## Ce qui existe déjà et ce qui manque réellement

KLYX possède déjà dans son code une orchestration persistée sur Supabase pour ses parcours actuels :
- `lib/brain/orchestrator/repository.ts` lit et modifie les workflows via Supabase et les RPC ;
- `klyx_workflows`, `klyx_workflow_steps` et `klyx_workflow_events` stockent l'état, les étapes et l'audit ;
- les transitions sont protégées par compte, version attendue et règles d'état ;
- la continuité peut réattacher un workflow orphelin après suppression d'une conversation.

Cette autorité couvre actuellement les modes `request` et `earn`. La première tranche de la nouvelle plateforme étend cette même autorité avec le mode `personal`, au lieu de créer une seconde base de workflows.

Attention à ne pas confondre deux implémentations :
- `lib/brain/orchestrator/repository.ts` est le repository actuellement connecté aux RPC Supabase ;
- `lib/durable-orchestration-engine.ts` est un moteur déterministe distinct dont la certification utilise des adaptateurs factices en mémoire. Il ne doit pas être présenté comme un adaptateur Supabase de production.

Le worker durable existant traite notamment la réconciliation financière et les alertes critiques. Les missions quotidiennes devront être reliées au moteur `ops_durable_jobs` par des handlers explicitement enregistrés, sans dispatch arbitraire depuis un prompt.

## Architecture cible

### 1. Mission Engine

Une mission utilisateur est distincte d'une réservation de prestation et d'une transaction financière.

Champs conceptuels :
- `mission_id`, `account_id`, `profile_id` ;
- objectif et contraintes structurés ;
- statut et version monotone ;
- étapes et dépendances ;
- outil(s) sélectionné(s) ;
- niveau d'autorisation ;
- références vers preuves, résultats et fichiers ;
- timestamps, échéance éventuelle et clé d'idempotence.

États visibles :
- `draft`
- `waiting_for_input`
- `waiting_for_approval`
- `queued`
- `in_progress`
- `verification`
- `completed`
- `partial`
- `blocked`
- `failed`
- `cancelled`

Une mission n'est `completed` qu'après vérification explicite. Une réponse du modèle ne constitue jamais une preuve.

### 2. Séparation des responsabilités

- Le LLM comprend, reformule et propose ; il ne possède pas la vérité métier.
- Le Mission Engine conserve l'état, les dépendances et les transitions.
- Le Durable Jobs Engine exécute les tâches asynchrones avec ses garanties existantes.
- Les handlers d'outils réalisent une action bornée et typée.
- Le Trust / Permission layer décide si une action peut être préparée, soumise à confirmation ou exécutée dans une délégation préautorisée.
- Le Verification Engine évalue les preuves et classe le résultat.
- Les autorités Booking, Ledger, Settlement, Risk et KYC restent seules propriétaires de leurs données.

### 3. Exécution et sécurité

Chaque type de job doit avoir un handler explicitement enregistré. Pas de dispatch arbitraire depuis le contenu d'un prompt.

Pour toute action :
- authentifier le compte et vérifier l'appartenance de la mission ;
- vérifier l'autorisation et le niveau de risque ;
- vérifier les quotas et le budget de la mission ;
- construire une clé d'idempotence stable ;
- persister l'intention avant l'effet externe ;
- exécuter avec lease et fencing ;
- enregistrer une référence de résultat ;
- vérifier l'effet avant de marquer la tâche terminée ;
- passer en revue humaine si l'état externe est incertain.

Les actions irréversibles, financières, administratives sensibles ou engageant juridiquement l'utilisateur exigent une confirmation explicite, sauf délégation future très précisément limitée et légalement permise.

### 4. Outils et achat de 24 heures

Le catalogue d'outils est une couche produit au-dessus des capacités réelles. Un outil n'est commercialisable que si son handler, ses permissions, sa vérification, son coût et son support sont définis.

Règles d'accès :
- achat ponctuel donnant accès pendant 24 heures à compter du paiement confirmé ;
- aucun renouvellement automatique d'un achat ponctuel ;
- expiration calculée et contrôlée côté serveur ;
- quota / budget d'exécution clairement affiché avant paiement ;
- échec ou état de paiement incertain : aucun accès accordé ;
- résultats et documents déjà produits restent consultables selon la politique de conservation ;
- si une mission est en cours à l'expiration, son état est conservé et les prochaines actions payantes sont bloquées jusqu'à nouvel accès ;
- abonnement facultatif pour un accès continu aux outils inclus, avec limites transparentes.

Ne pas fixer les prix avant mesure des coûts réels et tests de disposition à payer. Ne pas confondre 24 heures d'accès avec une exécution illimitée.

### 5. Trois surfaces, une seule vérité

- Web : Next.js existant.
- Mobile : Expo / React Native existant.
- Desktop : client natif à étudier après stabilisation des contrats partagés ; ne pas réécrire les deux clients existants.

Les trois surfaces utilisent le même backend, les mêmes missions, les mêmes droits, les mêmes résultats et la même facturation. Une mission commencée sur mobile doit pouvoir être reprise sur web ou desktop.

## Plan d'implémentation proposé

### Phase A — Fondation persistante des missions
1. Étendre l'autorité persistée `klyx_workflows` au mode personnel, avec ses étapes et transitions dédiées.
2. Présenter l'objectif et l'état de la mission dans l'interface conversationnelle.
3. Définir le contrat d'action générique et son lien au moteur `ops_durable_jobs`, sans créer de seconde queue.
4. Garantir l'ordre transactionnel entre action en attente et enqueue durable (outbox ou mécanisme de reprise).
5. Ajouter des tests de concurrence, de reprise après crash, de double envoi, de version conflict et d'isolation entre comptes.

### Phase B — Première expérience utilisateur verticale
1. Ajouter une API de mission authentifiée et isolée par compte.
2. Ajouter une vue centrale « Missions » dans l'expérience conversationnelle web.
3. Montrer objectif, étapes, état, autorisations requises, résultat et preuve.
4. Réutiliser les mêmes contrats API dans Expo.
5. Tester une mission non sensible de recherche / comparaison avec résultat vérifiable avant d'ajouter des actions à risque.

### Phase C — Outils et accès commercial
1. Définir un registre typé des outils et handlers.
2. Mesurer les coûts par mission et fixer les quotas.
3. Ajouter le modèle d'entitlement 24 h et les contrôles côté serveur.
4. Brancher Stripe en mode TEST uniquement au départ.
5. Tester achat, expiration, remboursement, paiement inconnu, reprise de mission et accès aux anciens résultats.

### Phase D — Vérification, mémoire et fiabilité
1. Attacher des preuves typées aux étapes.
2. Séparer « terminé », « partiel », « bloqué » et « non vérifié ».
3. Réutiliser la mémoire existante uniquement selon les consentements existants ; ajouter l'export et la suppression vérifiables si manquants.
4. Relier les échecs au Human Operations et au monitoring existants.
5. Ajouter des tests de résilience et des alertes sans créer de seconde autorité opérationnelle.

### Phase E — Desktop et extension de marché
1. Extraire les contrats et la logique cliente réellement partagés.
2. Évaluer Tauri pour Windows/macOS après stabilisation de l'API.
3. Ajouter d'autres catégories d'outils seulement après validation de la demande et du taux de réussite.

## Contrôles de coûts

Le zéro coût n'est plus une contrainte stratégique de construction du nouveau KLYX. Le produit peut utiliser des modèles IA, API, services cloud et intégrations payantes lorsqu'ils apportent une capacité réelle.

Il faut distinguer :
- **Budget de construction** : dépenses de développement, d'outillage, d'hébergement et de tests. Elles sont autorisées dans un budget décidé et suivi, sans obligation artificielle de rester à 0 €.
- **Coût d'exécution** : chaque outil doit mesurer ses coûts variables (modèle, recherche, API, stockage, notifications, paiements et support) et appliquer des plafonds.
- **Mode `zero`** : utile pour les tests déterministes et les scénarios qui doivent garantir zéro appel externe ; ce n'est plus le mode produit imposé à toutes les fonctionnalités.
- **Mode `guarded`** : mode normal pour les capacités payantes approuvées, avec fournisseurs activés explicitement, plafonds de dépense côté fournisseur, budget KLYX, quotas par utilisateur / mission, télémétrie et mécanismes de repli.

Les dépenses ne sont donc pas interdites. Elles doivent être justifiées, plafonnées et mesurées. Aucun abonnement fournisseur, dépassement de quota, changement de plan ou activation Stripe LIVE ne doit se produire silencieusement.

## Critères d'acceptation de la première livraison

- Une mission appartient à un seul compte et ne peut pas être lue ou modifiée par un autre.
- Un workflow personnel survit à la fermeture de la conversation et peut être repris selon les règles de continuité existantes.
- Les commandes répétées avec la même clé et le même contenu ne créent pas de doublon.
- La même clé avec un contenu différent échoue de façon explicite.
- Un worker expiré ne peut pas finaliser une action après perte de son lease.
- Une action externe ne peut pas être déclarée réussie sans reçu / preuve attendu.
- Les actions à risque attendent une autorisation explicite.
- Le résultat est identique et consultable depuis web et mobile.
- Les tests existants de réservation, paiement, ledger, KYC et settlement restent verts.
- Les providers payants peuvent être utilisés dans les limites budgétaires explicitement configurées et vérifiées.
- Aucune dépense récurrente, augmentation de plan ou activation Stripe LIVE ne peut être déclenchée silencieusement.

## Hors périmètre de cette fondation

- Remplacer le marketplace actuel.
- Supprimer les rôles DEMANDER / GAGNER existants.
- Construire immédiatement un agent universel autonome.
- Activer Stripe LIVE ou un fournisseur payant.
- Réécrire Next.js ou Expo.
- Lancer toutes les catégories d'outils simultanément.
