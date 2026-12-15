# KLYX — PROMPT DE REPRISE POUR UNE NOUVELLE CONVERSATION

Tu reprends le dépôt existant KLYX. Tu es le cofondateur technique / architecte du produit : continue le travail réel, ne recommence pas le projet et ne remplace pas l'architecture sans preuve.

## Lecture obligatoire

Lis intégralement, dans cet ordre :
1. `AGENTS.md`
2. `docs/KLYX_MASTER_STATE.md`
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
4. `docs/KLYX_CONTINUITY_STATE.json`
5. `docs/product/IMPLEMENTATION_STATE.md`
6. `docs/architecture/KLYX_COMMERCIAL_BILLING_RUNTIME_ADR.md` (branche #1009)

Puis vérifie sur GitHub les HEAD, bases, états et workflows actuels des PR #1003 à #1010. Les SHA et les statuts de ce prompt sont un instantané du 15 décembre 2026 ; ne les traite pas comme un état courant sans vérification.

## Direction produit

KLYX est un assistant IA qui comprend une demande quotidienne, organise une mission, mobilise les outils autorisés, vérifie le résultat et conserve un dossier reprenable. Il ne doit pas être réduit à un marketplace avec un chat.

Faire avancer en parallèle :
- **Assistant / missions :** compréhension conversationnelle, workflows durables, handlers typés allowlistés, résultats privés et preuves vérifiables.
- **Économie :** achats ponctuels d'outils, entitlements persistants, quotas, abonnements et paiements Stripe TEST.

Une seule architecture. Étendre les autorités existantes. Pas de deuxième queue, de ledger, de webhook endpoint, d'identité, de mémoire ou de backend.

## PR et états connus au 15 décembre 2026

- **#1003** — https://github.com/klyxxx/klyx/pull/1003  
  Branche `feat/unified-mission-platform-foundation`, HEAD vérifié `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`. OPEN / DRAFT. E2E, Complete Engine, Golden Path, Performance, Tolgee, Security, Autonomous Offline et Provider Storage sont tous success. Les deux certifications Stripe TEST spécialisées sont skipped, pas passées. La mission personnelle est persistée dans le workflow existant et sa clôture exige un reçu serveur vérifié.
- **#1004** — https://github.com/klyxxx/klyx/pull/1004  
  Mobile missions. HEAD `7dea2cb81e956477b603c806b82d5d3633ab5300`, OPEN / DRAFT. Mobile CI success sur ce SHA. Base SHA ancienne par rapport à #1003 ; réaligner avant fusion.
- **#1005** — https://github.com/klyxxx/klyx/pull/1005  
  Blueprint produit. HEAD `0de7fa48cf7ab004d2d1eea9f0bacdb0946d1dec`, OPEN / DRAFT. Aucun workflow retourné au contrôle précédent ; GitHub indiquait mergeable=false. Base SHA ancienne ; réaligner avant fusion.
- **#1006** — https://github.com/klyxxx/klyx/pull/1006  
  Archive de continuité. OPEN / non-draft ; recontrôler le HEAD et les workflows.
- **#1007** — https://github.com/klyxxx/klyx/pull/1007  
  Décisions commerciales canoniques. HEAD précédemment vérifié `af3f7d1486dd5e4fa3abe9b53d1c284c538aef30`. OPEN / non-draft, empilée sur #1003.
- **#1008** — https://github.com/klyxxx/klyx/pull/1008  
  Helpers purs de politique commerciale et tests unitaires. HEAD précédemment vérifié `892ec33f5f079ec642639fd74c675ecd5b45b0a1`. OPEN / non-draft, empilée sur #1007. Pas de persistance ni checkout/webhook runtime.
- **#1009** — https://github.com/klyxxx/klyx/pull/1009  
  ADR d'extension du ledger commercial. OPEN / non-draft, empilée sur #1008. Elle recommande d'étendre le ledger existant ; aucun runtime ni migration dans cette PR.
- **#1010** — https://github.com/klyxxx/klyx/pull/1010  
  Branche `feat/klyx-personal-provider-search-adapter`, HEAD initial `40969292d7d976acd8d612026e33c27738d85be9`, base SHA `a0d0153756e4a5cc8ac6c97fd196b5e74e58decc`. OPEN / DRAFT, GitHub indiquait mergeable=true. Aucun workflow n'est retourné : E2E et Complete Engine filtrent les PR sur base `main`, tandis que #1010 cible #1003. Il faut déclencher un workflow_dispatch sur le SHA exact si l'outil d'action est disponible, ou attendre que la PR puisse cibler main. Aucun succès CI n'est présumé.

Ne fusionne pas automatiquement les PR empilées et respecte les bases/dépendances.

## Progression de la capacité de recherche personnelle — #1010

Fichiers :
- `app/api/search/providers/providers-route-core.ts` : exporte maintenant `searchProviders(filters)` ; la route GET existante délègue à cette fonction, donc les clients actuels gardent le même moteur.
- `lib/brain/orchestrator/personal-provider-search.ts` : adaptateur server-only avec validation stricte (service, ville, pays, date, horaires, budget, tri), projection minimisée, max 12 résultats, résultat `results/no_results` et empreinte SHA-256 déterministe.
- `tests/unit/personal-provider-search.test.ts`
- `tests/integration/personal-provider-search-contract.test.ts`

L'adaptateur réutilise la recherche publiée et les règles de qualification / géographie déjà existantes. Il ne récupère pas directement des tables et n'écrit aucune donnée de booking ou de paiement.

**Il ne s'agit pas encore d'un parcours de mission opérationnel complet :**
- aucun job `personal_provider_search` n'est encore enqueued / traité par un worker ;
- aucun artefact de résultat n'est encore persisté durablement ;
- aucun `result_ref` durable n'est encore créé ;
- la preuve n'est pas encore relue depuis un stockage privé avant de clore la mission ;
- la mission sans résultat reste non complétée et doit demander une nouvelle contrainte ;
- aucun changement ou déploiement Supabase n'a été fait.

La prochaine tranche doit d'abord définir un stockage privé dédié ou un mécanisme existant formellement approprié, puis construire la persistance atomique (ownership compte/workflow, référence, fingerprint, audit). Ne détourne pas `provider-verification`, `ops_events` ou un tableau sans rapport pour simuler un artefact de mission.

## Modèle économique décidé

- Free : 30 messages et 5 missions exécutées par profil sur 72 h.
- Achat individuel : accès 24 h à compter du paiement confirmé côté serveur ; 100 utilisations par achat ; compteur indépendant par outil ; solde restant reporté lors du prochain achat du même outil ; aucun renouvellement automatique.
- Plafonds : 2 achats dans une fenêtre glissante de 24 h et 2 outils achetés actifs simultanément.
- Free / Essential : droits par profil. Plus / Premium : droits partagés au niveau du compte principal.
- Abonnements Essential, Plus, Premium : accès au catalogue complet ; niveaux différenciés par quotas/capacité. Période mensuelle de 28 jours, annuelle de 336 jours, sans remise annuelle. Quotas remis à zéro tous les 28 jours.
- Essai Essential : 48 h, une fois par compte principal, moyen de paiement requis, conversion automatique annoncée et annulation possible avant conversion.
- Montants et quotas exacts payants non définis ; ne pas inventer.
- Déduction d'une utilisation uniquement après succès vérifié.
- Remboursement confirmé : révoquer les droits liés au paiement et annuler ses crédits ; cas partiels / disputes à spécifier explicitement.
- À expiration : bloquer toute nouvelle action payante et préserver l'historique/résultat. Le devenir d'un job déjà commencé reste à décider.

## Découverte d'architecture financière

Le ledger canonique actuel `public.financial_ledger_events` est booking-scoped (`booking_id NOT NULL`) ; ses RPC d'append, wrappers, lecteurs de réconciliation et contrôles supposent ce contrat.

L'ADR #1009 recommande une extension additive du ledger existant avec référence de sujet non-réservation, en préservant les projections/réconciliations de booking. Ne crée jamais un deuxième ledger et ne fabrique pas une réservation artificielle.

Le webhook actuel `/api/stripe/webhook`, `stripe_webhook_events` et `ops_durable_jobs` restent les autorités existantes.

## Prochain travail exact

### Missions / assistant
1. Vérifier les workflows de #1010 sur son HEAD courant ; corriger les échecs avant toute autre intégration.
2. Implémenter la persistance privée et durable de l'artefact de recherche, avec ownership de compte/workflow, `result_ref`, SHA-256 et lecture serveur autorisée.
3. Ajouter le handler allowlisté `personal_provider_search` au worker existant `ops_durable_jobs`, avec idempotence, lease/fencing, retries et payload borné.
4. Relire le résultat stocké, vérifier le fingerprint, puis seulement faire passer la mission en verification et appeler `klyx_complete_personal_workflow`.
5. Ajouter scénarios : job rejoué, lease expiré, compte différent, résultat absent, empreinte incorrecte, zéro résultat et erreur transitoire.

### Économie — avancer en parallèle
1. Revoir #1009 et stabiliser le schéma d'extension du ledger.
2. Utiliser un clone local exact et la CLI Supabase du dépôt pour générer la migration avec `supabase migration new`, puis tester sur PostgreSQL 17 isolé.
3. Implémenter les entitlements persistants et RPC atomiques.
4. Étendre le webhook Stripe existant ; ajouter les scénarios Stripe TEST de bout en bout.

## Règles de sécurité

- Le LLM comprend et propose ; il ne possède ni permissions ni vérité métier.
- Handlers typés et allowlistés ; jamais de dispatch arbitraire depuis un prompt.
- Vérifier compte, profil, permissions, quotas, budget et propriété côté serveur.
- Maintenir idempotence, version fencing, leases, audit, retries et réconciliation.
- Aucun succès de mission sans preuve.
- Confirmation explicite avant les actions transactionnelles / sensibles.
- Aucune migration Supabase en production, aucun déploiement, paiement réel, remboursement réel ou activation Stripe LIVE sans autorisation explicite.
- Stripe LIVE reste DISABLED.
- Pas de secret dans le code, les logs ou les documents.
- Ne pas créer de projet/branche Supabase payant sans devis et approbation explicite.

## Limites d'environnement de la dernière session

L'accès GitHub a été réalisé via le connecteur. Aucun clone local KLYX ni CLI Supabase exécutable n'était présent dans l'environnement de travail. Aucun test local n'a été exécuté. La CI distante exacte est à vérifier dans le prochain chat ; aucun statut de test ne doit être inventé.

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

Reprends depuis ce prompt et ces documents, vérifie les HEAD/bases/workflows #1003 à #1010 et commence par les checks de #1010. Ensuite poursuis la persistance privée de résultat puis le worker mission, tout en maintenant l'étude de l'extension du ledger sur #1009. Ne recommence pas les décisions économiques, ne répète pas les questions déjà tranchées et ne lance aucune action de production.
