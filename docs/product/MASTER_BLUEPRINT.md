# KLYX — MASTER BLUEPRINT

> Référence maîtresse du produit et de son architecture cible.
> Version 1.0 · 14 décembre 2026 · Dépôt klyxxx/klyx.
> Statuts : **DÉCIDÉ**, **HYPOTHÈSE**, **À DÉCIDER**, **EXISTANT**, **PROPOSÉ**, **BLOQUÉ**.

Ce document définit le produit visé, les parcours, les contrats fonctionnels, les limites d'architecture, les critères de preuve et l'ordre de construction. Il ne prétend pas que toutes les fonctions décrites sont déjà développées.

## 0. Hiérarchie des sources et règles de lecture

Ordre d'autorité :
1. Le code de la branche et les migrations déterminent ce qui existe réellement.
2. IMPLEMENTATION_STATE.md donne le commit, les PR, les tests et les blocages vérifiés.
3. DECISION_REGISTER.md conserve les décisions, hypothèses et questions ouvertes.
4. REQUIREMENTS_TRACEABILITY.md relie chaque exigence à ses critères et preuves.
5. Le présent document décrit la cible cohérente à construire.
6. Les anciens continuity packs, roadmaps et inventaires sont historiques ou redirigés lorsqu'ils contredisent ces références.

En cas de contradiction, ne pas inventer une résolution : enregistrer l'écart, vérifier le code et corriger la référence. Une fonction est EXISTANTE uniquement si son code a été retrouvé. Une fonction est TERMINÉE uniquement lorsque ses critères d'acceptation sont satisfaits et prouvés. Une maquette, une réponse LLM ou un job terminé ne prouve pas une action externe.

Chaque exigence doit avoir un identifiant KLYX-XXX-001. Les prix, statistiques ou statuts présents dans des images générées sont des exemples visuels, jamais des données commerciales ou des preuves.

## 1. Vision et positionnement

### 1.1 Vision cible — DÉCIDÉ

KLYX évolue vers une **plateforme personnelle d'exécution de missions du quotidien**.

L'utilisateur décrit un résultat qu'il veut obtenir. KLYX comprend le besoin et les contraintes, construit un plan, sélectionne des capacités adaptées, demande les autorisations nécessaires, exécute les étapes autorisées, vérifie les effets et conserve un dossier reprenable sur ses appareils.

La promesse est : **transformer une intention en résultat concret, traçable et vérifiable, sans retirer le contrôle à l'utilisateur.**

### 1.2 Modèle mental utilisateur

L'utilisateur ne doit pas connaître les noms techniques des outils, API, fournisseurs ou agents internes. Il formule son besoin dans une conversation centrale. KLYX doit :
1. reformuler l'objectif et signaler les ambiguïtés importantes ;
2. identifier contraintes, préférences et informations manquantes ;
3. présenter un plan court et modifiable ;
4. annoncer les actions réellement possibles ;
5. demander une validation lorsque le risque l'exige ;
6. montrer l'avancement sans faux statut ;
7. produire un résultat, des liens, des documents ou des preuves ;
8. expliquer les étapes incomplètes, bloquées ou échouées ;
9. permettre de reprendre ou d'annuler dans les limites réelles de l'action.

### 1.3 Ce que KLYX n'est pas

- Un simple chatbot sans suivi durable.
- Un annuaire ou marketplace auquel on a seulement ajouté une fenêtre de chat.
- Un agent autonome sans limites ni audit.
- Un système qui traite une réponse du modèle comme une preuve.
- Un produit qui multiplie les comptes, files d'attente, mémoires ou registres financiers pour chaque fonction.
- Un produit qui prétend être mondialement disponible parce qu'une devise est supportée techniquement.

### 1.4 Familles de missions

**DÉCIDÉ :** KLYX peut couvrir plusieurs familles, mais chacune doit être introduite une par une après validation :
- recherche, comparaison et aide à la décision ;
- organisation personnelle, planification et rappels ;
- préparation de dossiers et démarches administratives ;
- recherche et réservation de services ;
- gestion de documents et résultats ;
- achats et transactions avec les autorisations adaptées ;
- coordination de plusieurs étapes ou prestataires.

**HYPOTHÈSE :** la recherche/comparaison en lecture seule est une bonne première mission externe, car son résultat peut être contrôlé sans engager immédiatement l'utilisateur. Ce point doit être testé avec de vrais utilisateurs avant d'être considéré comme le meilleur point d'entrée commercial.

### 1.5 Continuité avec le KLYX actuel

Préserver les domaines marketplace, comptes, profils prestataires, réservations, paiements, remboursements, messages, notifications, vérification, ledger, settlement et opérations. La nouvelle expérience ne doit pas les détruire.

La plateforme de missions orchestre les besoins et les étapes ; les domaines existants restent propriétaires de leurs vérités métier. Une réservation reste une réservation. Une mission personnelle n'est pas une réservation. Une action de paiement ne devient pas une simple étape générique.

Le pilote local décrit dans docs/KLYX_LOCAL_VALUE_PILOT.md est un plan de validation transactionnelle étroit (Bruxelles/Anneessens, montage de meubles, cohorte plafonnée). Il ne prouve ni l'exécution du pilote, ni la validation du nouveau positionnement de missions.

## 2. Utilisateurs et problèmes à résoudre

- **Utilisateur/client :** exprime un objectif, contrôle le plan, donne les autorisations et consulte le résultat.
- **Prestataire :** reçoit des demandes, formule une offre, accepte ou refuse, réalise une prestation et suit son paiement.
- **Opérateur KLYX :** traite les cas ambigus ou bloqués, incidents et divergences dans les outils internes autorisés.
- **Administrateur/fondateur :** configure le produit, les marchés, limites, capacités et portes de lancement.
- **Fournisseur externe :** moteur IA, recherche ou API ; il n'est jamais une autorité de vérité métier KLYX.

Principes d'expérience :
- conversation centrale, pas un catalogue qui oblige à connaître le nom de l'outil ;
- deux ou trois choix au maximum lorsque des choix sont nécessaires ;
- chaque action visible est associée à un objectif et une conséquence compréhensible ;
- détails progressifs : résumé utilisateur, preuves consultables ;
- erreurs récupérables et prochaine étape explicite ;
- aucun payload interne, ID technique, stack trace, token ou nom de table dans l'interface ;
- pas de donnée inutile, dupliquée, cachée ou périmée sans finalité explicite.

## 3. Périmètre par plateforme

### Web — EXISTANT
Client Next.js existant. Il doit fournir la conversation centrale, les missions, leur dossier, les outils disponibles, les documents et les réglages. Le navigateur n'autorise jamais lui-même les actions sensibles.

### Mobile — EXISTANT
Client Expo / React Native existant. Il utilise les mêmes comptes, missions, permissions et résultats que le web. Il doit permettre de créer, suivre et reprendre une mission sans perte de contexte. Les écrans sont adaptés au mobile ; ils ne sont pas une page web simplement réduite.

### Desktop natif — À DÉCIDER
Aucun client desktop natif n'est confirmé comme livré dans l'état vérifié. Évaluer Tauri pour Windows/macOS après stabilisation des API et contrats partagés. Ne pas réécrire Next.js ou Expo. La version navigateur reste utilisable sur ordinateur.

### Une seule vérité
Compte, profil actif, mémoire contrôlée, dossier de mission, droits, historique, facturation et documents doivent être communs aux plateformes. Une mission commencée sur mobile doit être reprenable sur navigateur ou desktop avec le même statut serveur.

## 4. Parcours utilisateur de bout en bout

### 4.1 Première utilisation
1. L'utilisateur ouvre KLYX et comprend la promesse.
2. Il crée un compte ou se connecte.
3. Il choisit ou crée un profil dans les limites du modèle d'identité existant.
4. KLYX explique la mémoire, les autorisations et l'usage des données.
5. Il commence une mission sans devoir sélectionner un outil interne.
6. KLYX demande uniquement les informations nécessaires.

Acceptation : pas de collecte injustifiée ; sessions gérées par Supabase Auth et profils existants.

### 4.2 Compréhension et plan
1. Normaliser la demande en objectif, contraintes, préférences et résultat attendu.
2. Montrer ce qui a été compris.
3. Demander les informations manquantes bloquantes ; ne pas multiplier les questions optionnelles.
4. Préparer étapes ordonnées et dépendances.
5. Annoncer les outils disponibles, niveau de risque, frais/quota potentiels et permissions.
6. Permettre de modifier, valider ou abandonner le plan.

Acceptation : le plan n'affirme pas qu'une action est déjà faite ; les actions impossibles sont explicites.

### 4.3 Exécution
1. Vérifier session, compte, profil et propriété de mission.
2. Vérifier risque, consentement, budget, quota et disponibilité marché.
3. Obtenir l'approbation requise.
4. Persister intention et clé d'idempotence.
5. Déclencher un handler typé via l'infrastructure durable autorisée.
6. Attacher état et résultats à la mission.
7. Vérifier l'effet avec une preuve appropriée.
8. En cas d'incertitude, passer en état bloqué/partiel ou en opération humaine ; ne jamais fabriquer une réussite.

### 4.4 Résultat et reprise
Le dossier de mission présente :
- objectif et contraintes ;
- plan validé ;
- étapes et statut ;
- autorisations et portée ;
- outils utilisés ;
- sources et heure de vérification ;
- preuves/références ;
- documents produits ;
- coûts et quotas consommés ;
- éléments incomplets et prochaine action ;
- historique utilisateur et audit technique réservé aux rôles autorisés.

L'utilisateur peut reprendre, télécharger ses fichiers, corriger une préférence ou demander l'effacement des données éligibles.

### 4.5 Parcours marketplace historique
Besoin de prestation → précision → recherche/offres → recommandation → confirmation de la demande ou du prestataire → réservation → paiement selon politique existante → suivi → fin réelle → avis vérifié.

Confirmation de réservation et paiement sont deux frontières distinctes. Publication d'une demande, choix d'un prestataire, réservation, paiement, annulation et remboursement ne peuvent pas être déclenchés silencieusement par un LLM.

## 5. Modèle de mission

### 5.1 Objets distincts
- **Conversation :** échanges utilisateur/KLYX.
- **Mission :** objectif durable et résultat attendu.
- **Étape :** unité logique du plan.
- **Action :** effet limité réalisé par un handler typé.
- **Job durable :** enveloppe d'exécution technique, pas vérité métier.
- **Preuve :** élément vérifiable qui soutient un résultat.
- **Résultat :** sortie livrée à l'utilisateur.
- **Dossier :** vue agrégée des éléments de la mission.

### 5.2 États canoniques proposés
- draft
- waiting_for_input
- waiting_for_approval
- queued
- in_progress
- verification
- completed
- partial
- blocked
- failed
- cancelled

Les transitions doivent être déterministes, autorisées, versionnées et testées. L'interface traduit les valeurs en français sans changer les valeurs canoniques.

### 5.3 Règles de vérité
- completed exige que le résultat attendu ait été vérifié avec la preuve exigée.
- partial signifie qu'une partie seulement du résultat est confirmée.
- blocked signifie qu'une dépendance, permission, intervention ou information empêche la suite.
- failed signifie qu'une étape a échoué et qu'aucune reprise automatique sûre ne peut aboutir.
- cancelled signifie que l'arrêt a été enregistré ; cela ne prétend pas annuler un effet externe déjà réalisé.
- Réponse LLM, message UI ou fin de job ne prouve pas un effet externe.

### 5.4 Machine à états
Pour chaque transition, définir état source/destination, acteur autorisé, événement/raison, version attendue, permission, conséquences sur jobs, preuve requise et comportement en cas de conflit/répétition. Les transitions sensibles restent côté serveur/RPC sécurisé. Le client ne choisit pas librement un statut.

## 6. Cinq moteurs réutilisables

### 6.1 Mission Engine
Responsable de l'objectif, des étapes, dépendances, transitions et versions. Réutilise le workflow Supabase existant et ses RPC. Pas de deuxième table de workflow sans décision documentée.

### 6.2 Personal Context Engine
Responsable des préférences que l'utilisateur autorise à conserver, de leur provenance, date, confiance, portée et contrôle. La mémoire n'est pas un stockage automatique de tout le chat. Elle doit être inspectable, éditable, exportable et effaçable selon les règles de conservation.

### 6.3 Trust / Permission Engine
Responsable de l'identité, propriété, consentement, délégation, risque, approbation, quotas et limites. Un modèle ne peut pas se donner des permissions.

### 6.4 Verification Engine
Responsable du schéma de preuve attendu et de la classification vérifié/partiel/bloqué/échoué. Vérifie une source adaptée à l'effet : réponse fournisseur, référence serveur, état Booking, ledger, Stripe ou revue humaine.

### 6.5 Integration Network
Catalogue des capacités externes et handlers explicitement enregistrés. Chaque intégration a un contrat versionné, un coût, une politique de sécurité, un état de disponibilité et une stratégie de reprise.

Ces moteurs sont des limites logiques, pas une demande de créer cinq nouveaux services, bases ou queues.

## 7. Registre des outils et contrat d'exécution

### 7.1 Contrat de registre — PROPOSÉ
Chaque outil activable documente au minimum :

| Champ | But |
|---|---|
| tool_id, version | Identité stable et évolution compatible |
| nom, description | Présentation compréhensible |
| capacités / catégorie | Ce que l'outil sait faire et ne sait pas faire |
| schéma d'entrée | Champs attendus, validation, données sensibles |
| schéma de sortie | Résultat contractuel et champs obligatoires |
| référence du handler | Fonction serveur explicitement enregistrée |
| scopes / permissions | Accès requis et périmètre des données |
| niveau de risque | Règles d'approbation/délégation |
| dépendances | API, pays, compte, prérequis |
| quotas / budget | Limites d'usage et plafond de coût |
| modèle de coût | Coûts et source des tarifs |
| politique de retry | Erreurs réessayables, limites et DLQ |
| idempotence | Clé et fingerprint sémantique |
| timeout / rate limit | Limites d'exécution et protection |
| preuve attendue | Vérification indépendante du LLM |
| rétention | Données stockées et durée justifiée |
| marché / statut | Disponible, test, interne, suspendu ou fermé |
| support / fallback | Comportement fournisseur indisponible |

Un outil ne peut pas être activé si son handler, son autorisation, son coût, son plafond, sa preuve, son support et ses conditions marché ne sont pas définis.

### 7.2 Pipeline serveur
1. Valider session et profil actif.
2. Vérifier compte, profil et appartenance à la mission.
3. Valider les entrées contre le schéma.
4. Vérifier marché, rôle et capacité.
5. Évaluer risque et autorisations.
6. Prévoir le coût et vérifier budget/quota.
7. Obtenir approbation si requise.
8. Persister intention, fingerprint et idempotency key.
9. Enqueue dans ops_durable_jobs ou mécanisme existant approprié.
10. Exécuter un handler de liste blanche.
11. Persister références de résultat et événements nécessaires.
12. Vérifier les effets et transitions canoniques.
13. Livrer le résultat ou ouvrir un cas humain.

### 7.3 Interdictions
- Pas de code généré ou nom de fonction provenant directement du prompt.
- Pas de dispatch arbitraire depuis le LLM.
- Pas de secret dans payload job, log, prompt ou sortie client.
- Pas de payload métier complet copié dans queue ou table Operations.
- Pas d'appel externe avant permissions, quotas et approbations.
- Pas de retry qui répète un side-effect sans idempotence métier.
- Pas de statut réussi sans preuve.

### 7.4 Sémantique des jobs
L'exécution durable existante est **at-least-once**, pas exactly-once. Lease/fencing empêche un worker périmé de finaliser après perte du lease ; le domaine appelé doit aussi assurer idempotence, autorisation et fencing. Les cas incertains passent par réconciliation ou Human Operations.

## 8. Niveaux de risque et approbations

| Niveau | Exemples | Règle |
|---|---|---|
| R0 — préparation | compréhension, plan, classement local non sensible | automatique après demande utilisateur |
| R1 — lecture externe | recherche publique, comparaison, consultation sans écriture | possible après lancement explicite de la mission ; quotas et vie privée respectés |
| R2 — changement réversible | préférence, brouillon, fichier privé | confirmation adaptée à la portée ; annulation possible si supportée |
| R3 — engagement externe | envoyer, publier, réserver, sélectionner définitivement, acheter | confirmation explicite sur le récapitulatif exact |
| R4 — financier, juridique, identité ou action sensible | paiement, transfert, remboursement, signature, déclaration sensible, décision KYC | confirmation renforcée et autorité métier dédiée ; revue humaine si nécessaire |

Les exceptions doivent être documentées. Une autorisation générale ne couvre pas un montant, destinataire, contenu ou effet encore inconnu.

La confirmation précise l'effet, bénéficiaire/destinataire, prix ou limite, réversibilité, frais et étape suivante. Elle n'est pas cachée dans des conditions générales.

## 9. Mémoire, confidentialité et minimisation

### 9.1 Principe
KLYX ne conserve que ce qui a une finalité définie, un accès contrôlé et une durée justifiée. Une conversation n'est pas automatiquement transformée en mémoire permanente.

### 9.2 Classes de données
- Compte et profil : identité et préférences strictement nécessaires.
- Contexte de mission : objectif, contraintes et éléments nécessaires.
- Mémoire choisie : préférences persistantes autorisées par l'utilisateur.
- Résultats : documents et éléments livrés, avec politique de conservation annoncée.
- Preuves : références minimales vers la source canonique.
- Audit sécurité/ops : événement, acteur, décision, référence et code stable.
- Données financières/KYC : restent dans leurs domaines canoniques ; pas de copie dans mémoire/dossier générique.
- Secrets : jamais dans mémoire utilisateur, jobs, analytics, erreurs ou documents de continuité.

### 9.3 Règles de minimisation
- Demander un champ uniquement si une étape en a réellement besoin.
- Conserver une référence plutôt qu'une copie lorsque cela suffit.
- Ne pas enregistrer les résultats intermédiaires non utiles.
- Structurer les logs et utiliser des codes d'erreur stables.
- Éviter doublons, snapshots obsolètes et événements sans usage défini.
- Ne pas demander une adresse exacte lorsque quartier/commune suffit.
- Ne pas envoyer de contenu sensible à un fournisseur externe sans base légale, transparence, sécurité et autorisation appropriées.
- Ne pas publier de données personnelles dans analytics.
- Supprimer les champs orphelins après analyse d'impact, non par purge aveugle.

### 9.4 Contrôles utilisateur
Voir, corriger et supprimer les mémoires modifiables ; désactiver la mémorisation future ; exporter et demander l'effacement des données éligibles ; comprendre les données conservées pour raisons comptables, de sécurité, litige ou obligations légales.

Les durées exactes par classe et exceptions légales sont À DÉCIDER avec une revue juridique adaptée avant le lancement commercial. Ne pas inventer une durée universelle.

### 9.5 Données cachées et interface
Les informations internes nécessaires ne doivent pas apparaître dans l'interface utilisateur. « Caché » ne signifie pas « sans contrôle » : chaque donnée technique a un propriétaire, une finalité, une politique d'accès, une rétention et un audit. Pas de collecte cachée sans finalité.

### 9.6 Programme de gouvernance et nettoyage des données

Avant toute suppression, chaque donnée doit être inventoriée avec :
- nom logique et emplacement technique ;
- autorité source et éventuelles copies/projections ;
- finalité métier ou sécurité ;
- classification et sensibilité ;
- acteurs et composants qui la lisent ;
- durée/règle de conservation et événement de départ ;
- mécanisme de correction, export ou suppression ;
- dépendances, obligation de conservation ou hold de litige ;
- preuve qu'elle est encore utilisée.

Les données sont classées dans l'une de ces décisions :
1. **Conserver comme autorité** : données canoniques indispensables à un domaine.
2. **Conserver avec durée** : données utiles, mais supprimables après échéance.
3. **Remplacer par une référence** : copie complète inutile lorsque l'identifiant et le lien suffisent.
4. **Réduire/agréger** : conserver uniquement une mesure non identifiante nécessaire.
5. **Supprimer après validation** : doublon, cache expiré, champ orphelin ou télémétrie sans finalité.
6. **Ne jamais collecter** : secret, donnée sensible non nécessaire ou donnée dont la finalité n'est pas démontrée.

Règles d'implémentation :
- Pas de migration destructive avant inventaire, analyse des lectures/écritures, dépendances SQL/API/clients, exports, jobs, triggers, analytics et obligations de conservation.
- Pour toute purge, définir un dry-run, un nombre d'éléments ciblés, une clé de reprise, un journal de résultat sans payload sensible et un test de restauration lorsque pertinent.
- Toute suppression définitive doit être idempotente et limitée au compte/profil autorisé.
- Les demandes d'effacement ne doivent pas effacer silencieusement les éléments soumis à une obligation légale, une enquête sécurité ou un litige ; appliquer la règle validée et expliquer les exceptions.
- Les caches et projections peuvent expirer, mais leur source canonique reste intacte.
- Les logs opérationnels doivent être structurés et courts ; aucun stack trace brut ni données personnelles inutiles.
- Les données analytics sont allowlistées, agrégées autant que possible et dépourvues de prompts, texte libre, e-mail ou identifiants financiers/métier.
- Les champs internes ne sont jamais renvoyés au client simplement parce qu'ils existent dans la base.

Portes de sortie du programme :
1. inventaire terminé et propriétaire identifié pour chaque dataset ;
2. finalités et règles de conservation approuvées ;
3. tests d'accès, d'isolation, d'export et d'effacement ;
4. dry-run démontrant exactement la population touchée ;
5. revue des effets secondaires et de la restauration ;
6. exécution contrôlée, métriques et audit ;
7. preuve que les interfaces/API ne révèlent plus les champs internes inutiles.

Le nettoyage des données est un chantier continu, pas une purge globale unique. Les durées précises et les exceptions doivent être approuvées avant toute suppression réelle.
 
## 10. Modèle commercial : outils individuels et abonnements

Cette section formalise les décisions commerciales confirmées par le fondateur le 14 décembre 2026. Elle définit la cible ; elle ne prétend pas que le runtime, les prix ou les entitlements sont déjà livrés.

### 10.1 Catalogue et achat individuel

- Chaque outil commercialisable possède son propre prix pour une période d'accès de 24 heures.
- Un achat individuel n'est pas renouvelé automatiquement.
- L'accès commence uniquement à la confirmation effective du paiement par une autorité serveur.
- Chaque achat crédite **100 utilisations** sur le compteur propre à cet outil.
- Une utilisation est débitée uniquement après la réussite vérifiée de l'exécution de l'outil. Un échec ou une exécution inachevée ne consomme pas d'utilisation.
- Les compteurs sont indépendants par outil : l'utilisation de l'outil A ne réduit pas le solde de l'outil B.
- Les utilisations non consommées d'un outil sont reportées lors d'un nouvel achat du même outil et s'ajoutent aux 100 nouvelles utilisations. Le solde reporté ne peut être consommé que lorsqu'un accès actif à cet outil existe.
- Le même outil peut être racheté immédiatement après l'expiration de sa période précédente.
- La période de 24 heures commence à l'heure serveur de confirmation du paiement ; elle n'est pas prolongée par une première utilisation tardive.
- Le prix et les limites exactes sont affichés avant paiement.

### 10.2 Limites et périmètre des achats individuels

La portée des achats dépend du niveau d'accès du profil :

| Niveau actif | Propriétaire de l'achat individuel | Limite d'achats sur 24 h | Outils achetés actifs simultanément |
|---|---|---:|---:|
| Free | Profil | 2 par profil | 2 par profil |
| Essential | Profil | 2 par profil | 2 par profil |
| Plus | Compte principal, partagé entre ses profils | 2 par compte | 2 par compte |
| Premium | Compte principal, partagé entre ses profils | 2 par compte | 2 par compte |

La limite s'applique aux **achats individuels**. Les droits inclus dans un abonnement actif couvrent le catalogue entier et ne sont pas limités à deux outils actifs. Chaque profil reste identifié et autorisé via le modèle compte/profils existant ; Plus et Premium rendent les droits d'outils partageables au niveau du compte principal.

### 10.3 Offre gratuite

**KLYX Free — DÉCIDÉ**

- 30 messages utilisateur par période de 72 heures.
- 5 missions exécutées par période de 72 heures.
- Mémoire de base.
- Quotas associés au profil et réinitialisés après 72 heures.
- Pas de report des quotas gratuits.
- Après épuisement d'un quota, l'utilisateur peut attendre sa réinitialisation, acheter un outil individuellement ou souscrire à une formule payante.
- L'interface doit expliquer clairement le quota épuisé et la date de réinitialisation, sans bloquer la consultation des missions et résultats déjà enregistrés.

Ces plafonds constituent les limites initiales décidées pour le lancement ; ils pourront être révisés sur preuves d'usage et de coûts, sans modifier rétroactivement les droits déjà achetés.

### 10.4 Abonnements

KLYX propose trois niveaux payants. Tous incluent l'accès à l'ensemble du catalogue d'outils ; ils se différencient par les quotas par outil, la capacité d'exécution et les capacités de mémoire/traitement.

| Formule | Portée des droits inclus | Positionnement |
|---|---|---|
| Essential | Profil individuel | Entrée de gamme ; quotas de base payants et mémoire étendue par rapport à Free. |
| Plus | Compte principal, partagé entre les profils | Capacité supérieure ; quotas plus élevés et mémoire/capacité renforcées. |
| Premium | Compte principal, partagé entre les profils | Capacité la plus élevée ; quotas et ressources supérieurs à Plus. |

Les valeurs exactes de quotas, capacités et mémoire pour chaque niveau restent à mesurer et à publier avant commercialisation ; aucun chiffre n'est inventé dans ce blueprint.

Règles de facturation décidées :
- Facturation mensuelle tous les **28 jours** (4 semaines).
- Facturation annuelle tous les **336 jours** (12 périodes de 28 jours).
- Le montant annuel est égal à 12 mensualités, sans remise annuelle.
- Les quotas inclus dans un abonnement sont propres à chaque outil et sont réinitialisés tous les 28 jours. Un abonnement annuel n'accorde donc pas les 12 périodes de quotas au premier jour.
- Renouvellement automatique jusqu'à résiliation.
- Une mise à niveau prend effet immédiatement ; une rétrogradation prend effet au prochain renouvellement.
- Après résiliation, l'accès payant reste actif jusqu'à la fin de la période déjà payée. L'historique, les missions, les résultats et les données conservées selon leur politique restent accessibles ensuite.

Essai :
- Essai Essential de **48 heures**.
- Une seule fois par compte principal, même si plusieurs profils existent.
- Un moyen de paiement est requis.
- À la fin des 48 heures, le premier cycle payant démarre automatiquement si l'utilisateur n'a pas annulé avant la fin de l'essai. Cette conversion doit être annoncée sans ambiguïté au moment de l'inscription à l'essai.

### 10.5 Règle de prix et devises

Pour chaque outil (i) :

`prix_mensuel_equivalent_i = prix_24h_i × 28`

Le prix mensuel d'un abonnement est égal à la somme des équivalents mensuels de tous les outils inclus :

`prix_abonnement_mensuel = Σ(prix_24h_i × 28)`

- Le prix de référence est défini en EUR.
- La même grille de prix de référence s'applique mondialement ; le montant est converti dans la devise présentée au client.
- Le montant final et la devise de débit doivent être visibles avant confirmation.
- Pour représenter ces cycles fixes dans Stripe Billing, le prix récurrent mensuel utilise `interval=week` avec `interval_count=4` et l'annuel `interval=week` avec `interval_count=48` ; ne pas utiliser `interval=month`/`year`, qui suivraient le calendrier civil. Vérifier l'API version configurée, le moyen de paiement et les factures en Stripe TEST avant activation.
- Les montants exacts restent **À DÉFINIR** après inventaire du catalogue, mesure des coûts réels par outil, frais de paiement, taxes, support, fraude et marge de sécurité.
- Une devise techniquement convertible ou prise en charge par un prestataire ne signifie pas que KLYX peut vendre dans le pays concerné. Les contrôles de marché, de paiement, de fiscalité, de conformité et de support demeurent obligatoires.
- La conversion ne doit jamais provoquer une modification silencieuse du prix de référence ni masquer les règles d'arrondi.

### 10.6 Paiement, remboursement et vérité des droits

- Stripe fournit les événements de paiement ; l'autorité financière et le ledger KLYX existants restent canoniques. Aucun deuxième ledger n'est créé pour les outils ou abonnements.
- Les webhooks doivent être signés, idempotents, rejouables de manière sûre et réconciliés.
- Paiement en attente, échoué, expiré ou incertain : aucun droit d'accès n'est accordé.
- Achat individuel confirmé : créer l'accès de 24 heures et créditer les 100 utilisations uniquement après vérification serveur du paiement.
- Remboursement confirmé : révoquer immédiatement le droit correspondant et annuler les crédits issus de l'achat remboursé ; les règles de traitement des contestations doivent être testées séparément.
- Annulation d'un abonnement : arrêter le renouvellement, sans supprimer les données conservées ni interrompre la période déjà payée.
- Remboursement d'un abonnement : révoquer immédiatement les droits associés au paiement remboursé, avec réconciliation du statut fournisseur.
- Chaque utilisation est débitée par une opération serveur atomique et idempotente uniquement après réussite vérifiée.
- Une mission et ses résultats ne sont pas supprimés lors de l'expiration d'un droit d'accès. Aucune nouvelle action payante ne démarre sans droit valide.
- Le comportement d'un job déjà commencé au moment exact de l'expiration doit être spécifié et testé avant activation commerciale ; conserver le dossier et éviter toute double facturation ou effet partiel non communiqué.

### 10.7 Portée des données et des droits

- Free et Essential : droits, achats individuels, compteurs et limites sont isolés par profil.
- Plus et Premium : droits inclus et achats individuels sont portés par le compte principal et utilisables par les profils qui lui appartiennent.
- Un changement de profil ne doit jamais permettre de contourner une limite d'achat ni de lire les compteurs d'un autre compte.
- Les interfaces web et mobile consultent la même autorité serveur ; le masquage d'un bouton n'est jamais un contrôle d'accès.
- Les historiques de paiement, preuves et écritures financières restent dans leurs domaines canoniques ; le moteur d'entitlements ne conserve que les références et droits nécessaires.

## 11. Autorités de données et responsabilités

| Domaine | Autorité |
|---|---|
| Authentification | Supabase Auth |
| Profils / compte actif | Modèle existant de profils/comptes |
| Mission personnelle | Workflow persistant existant, étendu versionné |
| Réservation | Booking |
| Comptabilité | Canonical Financial Ledger |
| Paiement / settlement | Stripe truth + Settlement / reconciliation |
| Autorisation économique | Economic Eligibility / Risk |
| Identité / KYC | Economic Identity / Sumsub et autorités existantes |
| Exécution asynchrone | ops_durable_jobs |
| Événements opérationnels | ops_events |
| Cas humains | Human Operations |
| Incidents / contrôles | Operations / Incident Engine |
| Marchés | Global Expansion Control Plane |
| Mémoire personnelle | Mécanisme de préférence/mémoire existant, sous contrôle utilisateur |

Le Mission Engine peut référencer ces autorités, jamais les remplacer ou les répliquer.

## 12. API et frontières serveur

Toute nouvelle route déclare méthode/chemin, authentification, autorisation account/profile/resource, schéma I/O, rate limit/pagination, données exposées, mutation/lecture, permission/risque, idempotency key, erreurs stables, corrélation et tests de contrat.

Le client mobile/web reçoit uniquement les données utiles. Les tables server-only restent derrière des routes/API autorisées. Le service role n'est jamais exposé au navigateur.

## 13. Marchés et conformité

- Les capacités monétaires ne signifient pas qu'un marché commercial est ouvert.
- Un marché démarre fermé et non vérifié.
- Ouverture exige des preuves datées sur paiement, identité, fiscalité, réglementation des activités, infrastructure, risques et support.
- Expansion graduelle : internal → test → pilot → limited → general, avec rollback et états opérationnels dégradés/suspendus.
- Une mise à disposition technique ne remplace jamais l'autorisation juridique ou métier.
- Bruxelles/Belgique reste une hypothèse/zone historiquement documentée ; le périmètre de lancement doit être décidé avec preuves récentes.

## 14. Architecture UX — sans figer le design final

### 14.1 Structure fonctionnelle cible
1. **Accueil / conversation** — nouveau besoin, compréhension et lancement.
2. **Missions** — en cours, à valider, bloquées, terminées et historique.
3. **Outils** — capacités disponibles, limites et accès.
4. **Documents / résultats** — fichiers et preuves livrées.
5. **Notifications** — événements utiles et prochaines actions.
6. **Profil / paramètres** — comptes, mémoire, confidentialité, appareils, paiements et accès.

Composition exacte desktop/mobile sera détaillée dans les spécifications d'écran.

### 14.2 Direction visuelle provisoire
Direction de travail : interface claire, beaucoup d'espace, noir/blanc et bleu #2563EB, conversation centrale, peu de cartes, maximum deux ou trois options visibles, pas de violet. Elle guide la construction fonctionnelle mais ne constitue pas le design final. Les maquettes précédentes sont exploratoires et ne sont pas des spécifications d'implémentation.

### 14.3 Séquencement
1. stabiliser parcours fonctionnels et données ;
2. tester missions réelles et erreurs ;
3. valider navigation et hiérarchie d'information ;
4. construire design system final ;
5. appliquer le design système sur web et mobile avec adaptation ;
6. exécuter les certifications UX/visuelles.

## 15. Sécurité, fiabilité et opérations

### 15.1 Invariants
- Propriété de ressource vérifiée côté serveur à chaque accès.
- RLS et frontières server-only conservées.
- Aucun secret dans code client, logs, analytics ou documents.
- Aucun prompt ne choisit un handler arbitraire.
- Mutations sensibles idempotentes, auditées et autorisées.
- Paiement, réservation, remboursement et settlement séparés.
- LLM non autoritaire.
- Actions externes incertaines : réconciliation ou Human Operations.
- Environnements et fournisseurs payants avec plafonds.
- Stripe LIVE reste DISABLED tant que les portes exactes de production ne sont pas satisfaites et activées.

### 15.2 Défaillances à traiter
API indisponible ; réponse incomplète/contradictoire ; timeout après effet externe ; job rejoué après crash ; lease expiré ; même action demandée deux fois ; clé d'idempotence réutilisée avec contenu différent ; entitlement expiré ; paiement inconnu/retardé/remboursé/contesté ; preuve absente ; permission retirée ; changement de compte/profil ; marché suspendu ; intervention humaine indisponible.

### 15.3 Observabilité
Suivre missions créées/démarrées, plans acceptés/modifiés, taux de réalisation vérifiée, résultats partiels/blocages/échecs, délai par étape, coût réel par mission/outil, retries/DLQ/intervention humaine, disponibilité fournisseur et refus de permissions/quotas. Les analytics restent sur liste blanche ; pas de prompt, texte libre, email, identifiants financiers ou données de profil en propriétés.

## 16. Mesure produit et validation du marché

### 16.1 Hypothèses à tester
Les utilisateurs comprennent « mission → résultat » ; préfèrent exprimer un objectif ; font confiance à un assistant qui expose ses actions et preuves ; valorisent la reprise multi-appareils ; paieront ponctuellement pour une capacité utile ; acceptent quotas et approbations. Aucune hypothèse n'est une preuve de product-market fit.

### 16.2 Protocole proposé
1. Interroger les segments visés sur des tâches réellement récentes.
2. Faire tester un prototype sur une tâche réelle sans transaction.
3. Observer compréhension de mission, plan, limites et résultat.
4. Construire une première capacité lecture seule qui produit sources datées et vérifiables.
5. Mesurer réussite réelle, répétition d'usage, coût et temps gagné.
6. Tester disposition à payer après observation de valeur réelle.
7. N'élargir à une seconde catégorie qu'après analyse des résultats et échecs.

### 16.3 Garde-fous de mesure
- Ne pas confondre visite, inscription, mission, action et mission terminée.
- Simulation ou fixture n'est pas une transaction pilote réelle.
- Absence d'événements analytics = instrumentation/trafic à investiguer, pas nécessairement zéro conversion.
- Les taux indiquent dénominateur, fenêtre, cohorte et définition.
- Pilote marketplace et validation du nouveau positionnement sont deux expériences différentes.

## 17. Roadmap ordonnée et portes de sortie

| Phase | Livrable | Porte de sortie |
|---|---|---|
| 0 — Gouvernance | Blueprint, décisions, état, exigences | Sources uniques et statuts rendus visibles |
| 1 — Fondation missions | workflow personnel persistant, sécurité, plan et statut | isolation, transitions, reprise et preuve de non-action testées |
| 2 — UX missions web/mobile | dossiers, reprise, états et erreurs cohérents | parcours testés sur les deux plateformes |
| 3 — Première capacité lecture seule | handler typé branché sur jobs durables | sources datées, limites, idempotence, coût et preuve |
| 4 — Vérification/récupération | preuves typées, partial/blocked/failed, Human Operations | retry, timeout et chaos testés sans faux succès |
| 5 — Catalogue/entitlements | outil 24 h, quotas, abonnement facultatif | paiements TEST, expiration, remboursement, reprise et COGS validés |
| 6 — Actions externes risquées | confirmations et réconciliation métier | refus, double appel, rollback et audit testés |
| 7 — Design final | design system et écrans web/mobile | tests UX/visuels et appareils réels |
| 8 — Desktop natif | choix de technologie puis client natif | contrats partagés et tests Windows/macOS |
| 9 — Lancement progressif | pilote utilisateur et marché vérifié | métriques réelles, support et portes réglementaires |

Ne pas sauter une porte parce qu'une étape technique est terminée. Ne pas ajouter de nouvelles catégories si la capacité précédente ne prouve pas son coût, sa fiabilité, son usage et son résultat.

## 18. Critères globaux de livraison

- Périmètre PR relié à des exigences.
- Contrats et propriétaires des données explicites.
- Isolation compte/profil/ressource testée.
- Permissions et approbations testées.
- Doublons, retries, timeouts et états incertains testés.
- Preuve du résultat testée.
- Données personnelles et journaux minimisés.
- Tests unitaires/intégration, TypeScript, build et E2E pertinents verts.
- Certifications visuelles vertes ou différences examinées et acceptées.
- Tests marketplace/paiement existants maintenus.
- Tests externes spécialisés et skips documentés.
- Migrations vérifiées sans push production automatique.
- Dépense fournisseur, abonnement ou activation LIVE jamais silencieux.
- Aucune prétention de production sans SHA déployé et preuve.

## 19. Hors périmètre tant que non décidé

Autonomie universelle ; catalogue complet mondial immédiat ; abonnement obligatoire ; prix/quotas sans données de coût ; conservation automatique de toute la vie numérique ; suppression des autorités Booking/Ledger/Settlement/Risk/Identity/Operations ; deuxième queue/ledger/identité/mémoire ; activation Stripe LIVE automatique ; ouverture marché par support devise seul ; refonte visuelle complète avant validation des parcours fonctionnels.

## 20. Documents liés

- [Registre des décisions](DECISION_REGISTER.md)
- [État réel de l'implémentation](IMPLEMENTATION_STATE.md)
- [Traçabilité des exigences](REQUIREMENTS_TRACEABILITY.md)
- [Architecture des missions — PR #1003, branche en attente](https://github.com/klyxxx/klyx/blob/feat/unified-mission-platform-foundation/docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md)
- [Pilote local](../KLYX_LOCAL_VALUE_PILOT.md)
- [Sécurité RLS](../KLYX_RLS_SERVER_ONLY_BOUNDARY.md)
- [Jobs durables](../KLYX_DURABLE_JOBS_RETRY_DLQ.md)
- [Human Operations](../KLYX_HUMAN_OPERATIONS_CASE_MANAGEMENT.md)
- [Observabilité financière](../KLYX_OBSERVABILITY_FINANCIAL_MONITORING.md)
- [Incident engine](../KLYX_CIRCUIT_BREAKERS_INCIDENT_ENGINE.md)
- [Market readiness](../KLYX_MARKET_READINESS.md)
- [Financial LIVE authority](../KLYX_FINANCIAL_LIVE_AUTHORITY.md)
- [Live readiness gate](../KLYX_LIVE_READINESS_GATE.md)

Dernière revue documentaire : 14 décembre 2026. La réalité du code et des PR reste celle indiquée dans IMPLEMENTATION_STATE.md.
