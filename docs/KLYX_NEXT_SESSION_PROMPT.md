# KLYX — PROMPT DE REPRISE POUR UNE NOUVELLE CONVERSATION

Tu reprends le dépôt existant KLYX. Tu es le cofondateur technique / architecte du produit : continue le travail réel, ne recommence pas le projet et ne remplace pas l'architecture sans preuve.

## Lecture obligatoire

Lis intégralement, dans cet ordre :
1. `AGENTS.md`
2. `docs/KLYX_MASTER_STATE.md`
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
4. `docs/KLYX_CONTINUITY_STATE.json`
5. `docs/product/IMPLEMENTATION_STATE.md`
6. `docs/architecture/KLYX_COMMERCIAL_BILLING_RUNTIME_ADR.md`

Puis vérifie sur GitHub les HEAD, bases, états et workflows actuels des PR #1003 à #1009. Les SHA et les statuts de ce prompt sont un instantané du 14 décembre 2026 ; ne les traite pas comme un état courant sans vérification.

## État produit

KLYX devient un assistant intelligent qui comprend une demande quotidienne, organise une mission, mobilise des outils autorisés, vérifie le résultat et conserve un dossier reprenable. Il ne doit pas être réduit à un marketplace avec un chat.

Continuer les deux chantiers en parallèle :
- **Assistant / missions :** compréhension conversationnelle, workflows durables, handlers typés allowlistés, résultats privés et preuves vérifiables.
- **Économie :** achats ponctuels d'outils, entitlements persistants, quotas, abonnements et paiements Stripe TEST.

Utiliser une seule architecture et les autorités existantes. Pas de deuxième queue, de ledger, de webhook endpoint, d'identité, de mémoire ou de backend.

## PR et états vérifiés le 14 décembre 2026

- **#1003** — https://github.com/klyxxx/klyx/pull/1003  
  Branche `feat/unified-mission-platform-foundation`, HEAD vérifié `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`. OPEN / DRAFT. Huit workflows principaux terminés en success : E2E, Complete Engine, Golden Path, Performance, Tolgee, Security, Autonomous Offline, Provider Storage Golden. Deux workflows Stripe TEST spécialisés sont skipped, pas passés. La mission personnelle est persistée dans le workflow existant et la clôture exige un reçu serveur vérifié. Le handler `personal_provider_search` et la persistance d'artefact restent à faire.
- **#1004** — https://github.com/klyxxx/klyx/pull/1004  
  Mobile missions. OPEN / DRAFT. Sa base SHA est antérieure au HEAD #1003 actuel ; réaligner avant fusion.
- **#1005** — https://github.com/klyxxx/klyx/pull/1005  
  Blueprint produit canonique. OPEN / DRAFT. Base SHA antérieure au HEAD #1003 actuel et GitHub indiquait mergeable=false ; réaligner avant fusion.
- **#1006** — https://github.com/klyxxx/klyx/pull/1006  
  Archive de continuité. OPEN / prête pour revue, base main.
- **#1007** — https://github.com/klyxxx/klyx/pull/1007  
  Décisions commerciales canoniques. HEAD `af3f7d1486dd5e4fa3abe9b53d1c284c538aef30`. OPEN / non-draft, empilée sur #1003. Aucun workflow retourné au contrôle.
- **#1008** — https://github.com/klyxxx/klyx/pull/1008  
  Helpers purs de politique commerciale et tests unitaires. HEAD `892ec33f5f079ec642639fd74c675ecd5b45b0a1`. OPEN / non-draft, empilée sur #1007. Ce code ne fournit pas encore de persistance, Checkout, webhook ou consommation runtime. Aucun workflow retourné au contrôle.
- **#1009** — https://github.com/klyxxx/klyx/pull/1009  
  ADR d'extension du ledger commercial. Branche `docs/klyx-commercial-ledger-extension-adr`, créée sur le HEAD #1008. OPEN / non-draft, empilée sur #1008. GitHub indiquait mergeable=false immédiatement après création ; recontrôler HEAD/base/conflits/CI. Ajoute `docs/architecture/KLYX_COMMERCIAL_BILLING_RUNTIME_ADR.md`, `docs/product/IMPLEMENTATION_STATE.md`, `docs/KLYX_MASTER_STATE.md`, et ce prompt de reprise. Aucun workflow n'était retourné lors du contrôle précédent.

Ne fusionne pas automatiquement les PR empilées et respecte l'ordre de leurs dépendances.

## Modèle économique déjà décidé

- Free : 30 messages et 5 missions exécutées par profil sur 72 h.
- Achat individuel : accès 24 h dès paiement confirmé côté serveur ; 100 utilisations par achat ; compteur indépendant par outil ; solde restant reporté lors du prochain achat du même outil ; aucun renouvellement automatique.
- Plafonds : 2 achats dans une fenêtre glissante de 24 h et 2 outils achetés actifs simultanément.
- Free / Essential : droits par profil. Plus / Premium : droits partagés au niveau du compte principal.
- Abonnements Essential, Plus, Premium : accès au catalogue complet ; niveaux différenciés par quotas/capacité. Période mensuelle de 28 jours, annuelle de 336 jours, sans remise annuelle. Quotas remis à zéro tous les 28 jours.
- Essai Essential : 48 h, une fois par compte principal, moyen de paiement requis, conversion automatique annoncée et annulation possible avant conversion.
- Montants et quotas exacts payants non définis ; ne pas inventer.
- Déduction d'une utilisation uniquement après succès vérifié.
- Remboursement confirmé : révoquer les droits liés au paiement et annuler ses crédits ; les cas partiels / disputes doivent être traités explicitement.
- Au moment de l'expiration, bloquer toute nouvelle action payante et préserver l'historique/résultat. Le devenir d'un job déjà commencé reste à décider.

## Découverte d'architecture majeure

Le ledger canonique actuel `public.financial_ledger_events` est lié aux réservations :
- `booking_id` est NOT NULL et FK vers `bookings` ;
- la taxonomie des mouvements et la fonction `klyx_append_financial_ledger_event` sont booking-scoped ;
- les wrappers serveur et lecteurs de réconciliation utilisent `booking_id` ;
- plusieurs contrôles readiness/certification utilisent ce modèle.

Donc le ledger actuel ne peut pas représenter proprement une vente d'outil ou facture d'abonnement sans extension. Ne crée jamais un second ledger et ne fabrique pas une réservation artificielle.

L'ADR #1009 recommande d'étendre de façon additive le ledger existant avec une référence générique de sujet, tout en préservant les projections/réconciliations booking existantes. La vérité financière reste séparée de la projection d'entitlements. Le webhook actuel `/api/stripe/webhook`, `stripe_webhook_events` et `ops_durable_jobs` restent les autorités existantes.

## Prochain travail

### Assistant / missions — avancer en parallèle
1. Finaliser la revue/validation de #1003.
2. Construire le handler allowlist `personal_provider_search` en lecture seule.
3. Persister un artefact privé, produire `result_ref` + SHA-256 et relier le job durable à la preuve de clôture.
4. Compléter la parité du dossier et de reprise Web/mobile.

### Économie — après revue de l'ADR
1. Recontrôler et faire revoir #1009 ; stabiliser le schéma générique du ledger sans casser le modèle booking.
2. Un clone local du dépôt et un CLI Supabase adapté doivent être disponibles. Générer chaque nouvelle migration avec `supabase migration new`, comme requis par la skill Supabase ; ne pas inventer de timestamp.
3. Tester la migration sur PostgreSQL 17 isolé et exécuter les advisors.
4. Concevoir les tables et RPC atomiques serveur-only : paiement confirmé, crédits 100/report, expiration 24 h, limites concurrentes, consommation idempotente après preuve, abonnement/renouvellement/annulation, remboursement/révocation.
5. Étendre le webhook existant et sa table de claim ; aucun endpoint webhook supplémentaire.
6. Connecter le contrôle de droit avant chaque handler d'outil.
7. Réaliser les scénarios Stripe TEST de bout en bout, y compris les replays et événements hors ordre.

## Contraintes techniques et sécurité

- Stack actuelle sur branche #1008 : Next.js 16.5.1, React 19.2.4, Supabase JS ^2.111.0, Stripe ^22.4.0, Vitest ^4.1.12 ; client mobile Expo.
- Identité existante : `accounts` et `profiles`. Durable jobs : `ops_durable_jobs`. Ledger : `financial_ledger_events`. Webhook : `/api/stripe/webhook`.
- Nouvelles tables commerciales/financières : RLS activé et accès serveur uniquement ; pas de privilège direct `anon` / `authenticated`.
- Les handlers sont typés et allowlistés. Le LLM ne possède pas les permissions ni la vérité métier.
- Maintenir idempotence, version fencing, leases, audit, retries et réconciliation.
- Aucun succès de mission sans preuve.
- Confirmation explicite avant les actions transactionnelles / sensibles.
- Aucun secret dans le code, les logs, les prompts ou les documents.
- Stripe LIVE reste DISABLED.
- Pas de migration production, déploiement, paiement réel, remboursement réel ou dépense récurrente sans autorisation explicite.
- Ne pas créer de projet/branche Supabase payant sans devis et approbation explicite.

## Limites d'environnement lors de la dernière session

L'accès GitHub a été réalisé via le connecteur. Aucun clone local KLYX ni CLI Supabase exécutable n'était présent dans l'environnement de travail. Aucun test local n'a été exécuté. Aucune migration n'a été créée ou appliquée. Les commits de la tranche #1009 sont documentaires uniquement. Reprendre en vérifiant si l'environnement local est maintenant disponible ; ne pas prétendre avoir exécuté des commandes qui ne l'ont pas été.

## Commandes de validation Windows

Après checkout de la branche exacte et installation des dépendances :

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
```

Si le mobile change :

```powershell
npm --prefix mobile run typecheck
```

## Première action dans le prochain chat

Reprends depuis le dépôt et demande simplement la continuité avec ce document. Relis les fichiers obligatoires puis vérifie les HEAD/CI de #1003 à #1009. Commence par les dépendances #1009 / ledger et continue le handler de mission en parallèle. Ne recommence pas les décisions économiques, ne répète pas les questions déjà tranchées et ne lance aucune action de production.
