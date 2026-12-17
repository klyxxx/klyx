# KLYX — MASTER STATE

Mise à jour de l'état du dépôt : 17 décembre 2026  
Dépôt : https://github.com/klyxxx/klyx  
Branche : `feat/unified-mission-platform-foundation`  
PR : https://github.com/klyxxx/klyx/pull/1003 — ouverte, en brouillon, non fusionnée au dernier contrôle.
Charte produit normative : [docs/KLYX_PRODUCT_CHARTER.md](KLYX_PRODUCT_CHARTER.md). Cette charte définit la cible ; ce fichier décrit l'état réel.

> Lire ce fichier avant toute modification. Vérifier la tête GitHub et la CI après chaque évolution : ce document est un instantané de continuité, pas une preuve d'état distant.

## 1. Résumé de la vision produit — voir la charte normative

KLYX est un **assistant IA universel pour accomplir les tâches de la vie quotidienne**. Ce n'est plus un marketplace de services auquel on ajoute une couche conversationnelle.

L'utilisateur décrit un objectif. KLYX doit :
1. comprendre le résultat attendu, le contexte et les contraintes ;
2. demander les précisions manquantes ;
3. construire un plan concret ;
4. sélectionner des capacités/outils typés ;
5. vérifier les autorisations, quotas et budgets ;
6. demander confirmation avant les actions sensibles ;
7. exécuter les étapes autorisées ;
8. vérifier les résultats avec des preuves ;
9. permettre de reprendre chaque mission sur web et mobile, puis desktop.

Les domaines services, prestataires, réservations, messages et paiements deviennent des **capacités secondaires** utilisables lorsqu'elles répondent à une mission. Ils ne dictent plus l'identité, l'accueil, la navigation ou l'inscription.

## 2. Décision sur l'ancien KLYX

L'ancien marketplace est retiré progressivement du parcours principal :
- pas de choix obligatoire « client / prestataire » à la création du compte ;
- pas de page d'accueil orientée recherche de prestataires ou réservation ;
- pas de navigation principale organisée autour du marketplace ;
- aucune nouvelle fonctionnalité ne doit être conçue comme un module marketplace par défaut.

Ce retrait ne signifie pas la suppression immédiate du code, des tables, des profils historiques ou des flux financiers. Ils restent des capacités héritées jusqu'à ce que tous leurs consommateurs aient été audités et remplacés. Aucune donnée ni migration de production n'est supprimée dans cette première tranche.

## 3. Première tranche livrée dans la branche

- La page d'accueil publique présente KLYX comme assistant universel et non comme annuaire de services.
- Les exemples publics sont des tâches génériques (comparer un achat, préparer un document, organiser un projet, coordonner un service).
- Les boutons d'entrée publique mènent à un compte générique sans paramètre de rôle.
- Les métadonnées SEO sont repositionnées sur l'assistant IA.
- L'inscription ne demande plus de choisir client ou prestataire ; elle présente un compte universel.
- La valeur Auth technique `account_type: "client"` reste temporairement pour compatibilité du schéma uniquement. Elle ne doit pas déterminer les capacités, les droits ou l'accès commercial.
- Les contrats de tests et le script `scripts/check-step-14-02.ps1` ont été adaptés au parcours d'inscription universel.
- L'identité visuelle de cette tranche utilise le bleu de marque `#2563EB`, pas le violet.

La branche contient également la première tranche de missions personnelles déjà présente dans la PR #1003 : intent `personal_task`, mode workflow `personal`, persistance du workflow et garde de clôture exigeant une preuve serveur. Cette tranche n'est pas encore un moteur universel complet.

Le registre typé des capacités est utilisé par `lib/brain/orchestrator/assistant-workflow.ts`. Trois capacités sont activées : `mission.workflow.create_or_resume`, `mission.workflow.find_latest_active` et `research.web.search`. La recherche web est une capacité serveur en lecture seule, avec worker durable versionné, confirmation explicite par mission et un seul appel fournisseur facturable par job. Le rapport est maintenant enregistré comme artefact immuable, lié à l'action par une référence et une empreinte SHA-256. La migration, le flag de recherche, le contrôle de dépenses gardé et le scheduler restent fermés en production.

## 4. Fondations à conserver

Réutiliser les autorités existantes :
- Supabase Auth, compte principal et profils multiples ;
- conversation, mémoire et préférences avec consentements ;
- `klyx_workflows`, `klyx_workflow_steps`, `klyx_workflow_events` ;
- `ops_durable_jobs` pour leases, idempotence, retries et DLQ ;
- `ops_events`, Human Operations, monitoring et incident engine ;
- Stripe et ledger canonique, comme autorités financières ;
- application web Next.js et application mobile Expo/React Native.

Ne pas créer une deuxième queue, un deuxième ledger, une deuxième identité ou une deuxième mémoire. `lib/brain/orchestrator/repository.ts` est le repository actuellement connecté aux RPC Supabase. `lib/durable-orchestration-engine.ts` est un moteur déterministe avec adaptateurs en mémoire, pas un repository de production.

## 5. Éléments à ne pas reprendre comme prochaine priorité

La recherche de prestataires spécifique à la mission personnelle n'est pas le prochain chantier. Une tranche de code provider-search a été brièvement ajoutée sur la branche puis annulée par un commit de revert ; ne pas la réintroduire par défaut.

Le registre de capacités est maintenant amorcé, mais ce n'est pas encore un exécuteur universel.

- Les capacités actives comprennent la création/reprise, la lecture des workflows existants et `research.web.search`.
- `research.web.search` dispose d'un worker versionné, borné à un appel OpenAI Responses `web_search`, en lecture seule, avec confirmation explicite et une seule tentative durable.
- Ouverture de sources, comparaison, brouillons de documents, publication externe et paiement restent planifiés et non dispatchables.
- Les identifiants inconnus, capacités planifiées, identités compte/profil manquantes, scopes manquants et confirmations requises échouent de manière fermée.
- La persistance des plans v1 passe par `klyx_workflow_steps`, sans deuxième table de mission. `lib/brain/orchestrator/mission-plan-runtime.ts` valide, empreinte et persiste le plan dans l'étape `plan` du workflow personnel.
- `klyx_workflow_actions` conserve l'action durable par étape. Le RPC `klyx_enqueue_mission_capability_job` persiste l'action puis appelle `klyx_enqueue_durable_job` dans la même transaction SQL.
- `lib/mission-runtime-worker-server.ts` consomme le type `mission_capability_execution` via `ops_durable_jobs`, avec les leases, l'idempotence, les retries et la DLQ existants. Le worker revalide compte, profil, version du workflow, empreinte du plan et allowlist du handler.
- Les workers durables autorisés sont `mission.workflow.find_latest_active.v1` et `research.web.search.v1`. Le second exige `confirmationGranted=true`, reprend uniquement l'objectif initial de la mission, valide compte/profil/version/empreinte, limite le job à une tentative et bloque les nouvelles tentatives après un résultat externe incertain.
- `research.web.search` utilise `lib/brain/research/openai-web-search.ts`, l'API `/api/brain/mission-research` et le worker `lib/mission-runtime-worker-server.ts`. Le worker n'accepte que l'objectif initial stocké sur la mission, vérifie la confirmation utilisateur et ne réclame qu'un job par tick.
- Le résultat long est stocké dans `klyx_mission_artifacts`, lié au compte, au profil, au workflow et à l'action. Le JSON d'action conserve uniquement `artifactRef`, `artifactType` et `contentSha256`. `klyx_mission_artifact_verifications` enregistre un reçu versionné ; les empreintes, les URL HTTP(S), les domaines, l'unicité des sources, les horodatages et le reçu de coût sont contrôlés côté serveur.
- La rétention est bornée à 90 jours par `mission_standard_90d_v1`. `klyx_purge_expired_mission_artifacts` supprime les artefacts expirés par lots après journalisation ; ce RPC n'est pas encore planifié.
- Le verdict `passed` signifie provenance et intégrité contrôlées. `factualAccuracy` reste explicitement `not_assessed` : aucune vérification indépendante de la vérité des affirmations n'est implémentée.
- Le code et les migrations sont proposés dans cette PR uniquement. Les artefacts sont lisibles/écrits via le serveur seulement (accès navigateur révoqué). Le scheduler reste désactivé par défaut, le flag de recherche est absent par défaut et aucun secret Vault de worker n'est configuré. Aucune migration, recherche externe ou dépense fournisseur n'a été exécutée en production.
- Les entitlements, quotas utilisateurs et un registre partagé de consommation/budget restent à construire. En mode gardé, le plafond fournisseur OpenAI doit être réellement configuré avant de confirmer `KLYX_PROVIDER_OPENAI_SPEND_CAP_CONFIRMED=1`.
- Le contexte mémoire existant est encore partiellement orienté client/prestataire. Ne pas réutiliser `client-memory-context` pour les missions personnelles universelles sans une couche mémoire neutre, limitée aux préférences autorisées et activée explicitement.

Le plan universel v1 et la mémoire universelle de profil sont intégrés aux missions personnelles. La recherche web en lecture seule est raccordée au worker durable et à une persistance d'artefacts v1. Elle reste désactivée en production tant que le contrôle durable des coûts, les budgets partagés, la migration et l'activation du scheduler ne sont pas validés.

### Contrat de plan de mission v1 — livré

`lib/brain/orchestrator/mission-plan.ts` expose `validateKlyxMissionPlan` et `assertKlyxMissionPlanCapabilitiesEnabled`.
- Le contrat versionné borne l'objectif, les contraintes, le nombre d'étapes et les dépendances.
- Chaque capacité possède une liste typée de champs d'entrée et de sortie dans le registre ; les étapes ne transportent que des références vers l'objectif, une contrainte ou une sortie précédente.
- Les dépendances doivent respecter l'ordre topologique et les références de sortie doivent correspondre au schéma déclaré de la capacité source.
- Les identifiants de capacité inconnus, les champs supplémentaires (identité, handler, permissions, confirmation ou budget), les types incompatibles et les capacités planifiées sont refusés au préflight d'exécution.
- Le validateur produit un contrat de proposition immuable. `persistKlyxMissionPlan` le stocke ensuite dans l'autorité de workflow existante. `enqueueKlyxMissionCapabilityStep` n'autorise que les capacités possédant un worker enregistré et appelle le RPC atomique de persistance d'action/enqueue.
- Le premier worker produit un instantané de workflow, un résultat empreinté et un reçu `workflow_snapshot`. Il ne réalise aucune action externe et ne peut pas fermer une mission.
- Le scheduler `ops_mission_runtime_scheduler` est distinct du scheduler financier, désactivé par défaut et utilise `klyx_mission_scheduler_token` dans Supabase Vault. La migration n'est pas appliquée en production et aucun secret n'a été configuré.


### Intégration conversationnelle du plan — livrée

- app/api/brain/converse/route.ts résout d'abord le workflow personnel rattaché au compte, au profil et à la conversation authentifiés.
- loadKlyxPersonalMissionObjective relit l'objectif initial stocké dans le contexte du workflow avec les filtres compte/profil ; l'historique récent n'est qu'un fallback.
- generateKlyxPersonalMissionTurn utilise le fournisseur LLM existant soumis au contrôle de coût ; il demande une proposition JSON structurée, sans autoriser l'exécution.
- parseKlyxPersonalMissionProposal impose un format fermé et remplace l'objectif proposé par le premier objectif utilisateur de la mission. Les capacités et les références sont ensuite contrôlées par validateKlyxMissionPlan.
- Un plan n'est persisté que lorsque la proposition est valide et que le workflow personnel est à l'étape comprehension. La persistance garde klyx_workflow_steps comme autorité et le fingerprint SHA-256 existant.
- Les tours suivants rechargent et vérifient le plan persisté ; ils ne génèrent pas un second plan concurrent.
- AssistantThread restitue l'objectif, les contraintes et les étapes ; seules les capacités ayant un worker durable borné sont marquées intégrées. Les autres sont marquées « À intégrer ».
- Le parcours conversationnel n'appelle ni le dispatcher ni le worker. Aucune action externe, publication, réservation ou dépense n'est lancée automatiquement.
- Sans fournisseur LLM autorisé, ou si la réponse structurée est invalide, KLYX reste en clarification et ne persiste aucun plan.


### Mémoire universelle de profil v1 — livrée

- La mémoire universelle réutilise la ligne profil de public.user_preferences et le journal public.user_memory_events. Aucune deuxième table de mémoire n'est créée.
- La mémoire est désactivée par défaut. Le consentement explicite est enregistré avec la version klyx-universal-memory-v1, les dates de consentement et de révocation.
- Le contrat n'accepte que cinq préférences courtes : langue, style de réponse, ville habituelle, devise et unités. Les notes libres, données de foyer, adresses exactes, secrets et instructions arbitraires sont refusés.
- Les lectures restent server-only et filtrées par le profil authentifié. L'API universelle accepte tous les profils, client ou prestataire ; elle n'utilise pas l'ancien adaptateur mémoire client.
- PATCH et DELETE passent par klyx_set_universal_profile_memory. L'écriture des préférences, l'état de consentement et l'événement de création/modification/révocation sont atomiques. La révocation vide les préférences dans la même transaction.
- L'audit d'utilisation écrit uniquement les noms de champs transmis, la surface et la version de schéma ; il ne copie aucune valeur de mémoire.
- La lecture et l'audit d'utilisation passent maintenant par `klyx_load_universal_profile_memory_for_use`, dans une même transaction qui verrouille le profil puis les préférences avec le même ordre que la révocation. Un refus de consentement ou un échec d'audit ne retourne aucune valeur mémoire.
- Les missions personnelles ne chargent la mémoire que si le consentement est actif, si le message demande explicitement de reprendre les préférences et si le fournisseur LLM est autorisé. La lecture-audit atomique est terminée avant l'envoi au modèle.
- Les valeurs mémorisées sont sérialisées comme données utilisateur non fiables dans le message utilisateur. Elles ne deviennent jamais des instructions système, des permissions ou des faits d'exécution.
- L'interface de contrôle est disponible dans /settings/memory et liée depuis Settings. Les anciennes préférences client/prestataire restent séparées et inchangées.
- La migration est proposée dans cette PR et testée par CI isolée ; elle n'est pas appliquée en production.

## 6. Modèle économique cible — non encore livré

Hypothèses à construire et valider :
- compte principal avec accès gratuit défini ;
- accès ponctuel à une capacité pour 24 heures ;
- abonnement facultatif pour accès étendu ;
- achats et abonnements attachés au compte principal, même si plusieurs profils existent ;
- quotas, coûts, plafonds et entitlements contrôlés côté serveur.

Aucun prix, revenu par mission ou marge n'est validé. Mesurer les coûts réels des fournisseurs, modèles IA, stockage, paiement et support avant de fixer les tarifs. Les achats ponctuels ne se renouvellent pas automatiquement.

## 7. Plateformes

| Surface | État |
|---|---|
| Web | Next.js existant ; première entrée assistant universelle |
| Mobile | Expo / React Native existant ; parité dossier de mission à construire |
| Desktop | Application native Windows/macOS non identifiée ; à construire après stabilisation des contrats partagés |

Une seule identité, mémoire, source de données, mission, permission et autorité économique pour toutes les surfaces.

## 8. Sécurité non négociable

- Le LLM comprend, clarifie et propose ; il n'est pas l'autorité métier.
- Chaque capacité aura un contrat typé, des permissions, un coût, un handler et une stratégie de vérification.
- Aucun dispatch arbitraire depuis le prompt.
- Vérification serveur du compte principal, du profil actif, des permissions, de l'entitlement, du quota et du budget.
- Idempotence, version fencing, leases, audit et reprise sûre après erreur.
- Pas de mission terminée sans preuve vérifiée.
- Confirmation explicite avant réservation, paiement, publication, engagement juridique, annulation financière ou autre action sensible.
- Les autorités Booking, Ledger, Settlement, Risk et KYC restent propriétaires de leurs données jusqu'à migration auditée.
- Les migrations Supabase et déploiements production peuvent être exécutés lorsqu'ils sont nécessaires à une release validée : CI verte sur le HEAD exact, revue de migration, sauvegarde et rollback définis, smoke tests et surveillance. La migration mémoire de cette PR reste proposée et non appliquée en production.
- Stripe LIVE reste une autorisation financière distincte ; aucune activation ou dépense LIVE n'est incluse dans cette séquence.
- Aucun secret dans le code, les logs, les tests ou les documents.

## 8.1 Langues — périmètre de livraison

- L'application reste en français uniquement pendant la construction du moteur universel, de la mémoire et de la continuité multi-appareils.
- EN/NL/DE et les autres catalogues déjà disponibles sont conservés dans le dépôt, mais masqués dans Settings et exclus du runtime Tolgee publié.
- Les préférences de langue historiques sont ramenées à `fr`, pour éviter les écrans partiellement traduits.
- Aucune nouvelle traduction ni promotion de langue ne doit retarder les fondations fonctionnelles. La réactivation et la QA multilingue arrivent en phase de finition.
- `KLYX_FULLY_TRANSLATED_LOCALES` décrit les ressources traduites disponibles ; `KLYX_PRODUCT_RELEASE_LOCALES` décrit les langues réellement exposées.

## 9. Prochaine séquence

1. Terminer les certifications et l'audit SQL sur le HEAD exact de la PR ; garder migration, recherche externe et scheduler de production désactivés.
2. Construire un registre durable des coûts fournisseur et une réservation atomique de budget au compte principal, partagé entre profils, avant tout appel facturable.
3. Ajouter une vérification factuelle indépendante (pas seulement provenance/empreinte), avec un verdict `verified`, `partially_assessed` ou `inconclusive` et une escalade Human Ops lorsqu'une affirmation est contestée.
4. Certifier perte de réponse fournisseur, replay, idempotence, fencing des leases et absence de double appel facturable ; planifier le purgeur d'artefacts uniquement après revue opérationnelle.
5. Ajouter reprise/parité mobile ; préparer ensuite desktop. Ne pas réintroduire la recherche de prestataires marketplace.
6. Réintégrer les outils historiques uniquement lorsqu'ils sont sélectionnés par le cerveau et autorisés.

## 10. Validation Windows

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
npm --prefix mobile run typecheck
```

La CI doit être verte sur le HEAD exact. Une réussite sur un commit antérieur ne valide pas un nouveau commit. Les migrations peuvent être testées en environnement isolé ; aucune migration de production n'est exécutée dans cette tranche.
