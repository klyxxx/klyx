# KLYX — CHARTE PRODUIT
## Document de référence : ce que KLYX doit devenir

- **Statut :** référence normative de direction produit
- **Version :** 1.0
- **Date :** 15 décembre 2026
- **Dépôt :** [klyxxx/klyx](https://github.com/klyxxx/klyx)
- **Périmètre :** vision, promesse, expérience, principes de décision et critères de réussite

> Cette charte décrit le produit que nous construisons. Elle ne prétend pas que toutes les capacités décrites sont déjà disponibles. L'état réel du code, les fonctionnalités livrées et les blocages restent documentés dans `docs/KLYX_MASTER_STATE.md`. L'architecture technique décrit comment construire ce produit.

---

## 1. La définition de KLYX

**KLYX est un assistant intelligent qui aide une personne à accomplir ses tâches et à atteindre ses objectifs dans la vie quotidienne.**

L'utilisateur explique ce qu'il veut obtenir, avec ses mots. KLYX comprend le résultat recherché, tient compte du contexte et des contraintes, organise le travail, mobilise les capacités appropriées, réalise les étapes autorisées, vérifie le résultat et conserve une trace permettant de reprendre le travail.

KLYX ne doit pas être seulement une intelligence artificielle qui répond à des questions. Il doit devenir un système qui transforme une demande en résultat concret, traçable et vérifiable.

### La promesse centrale

**« Explique ce que tu veux accomplir. KLYX organise le travail et t'aide à obtenir le résultat. »**

Cette promesse impose trois exigences :
1. KLYX doit comprendre le but réel, pas seulement répondre littéralement à la phrase.
2. KLYX doit pouvoir passer de la réponse à l'action lorsque les capacités et autorisations nécessaires existent.
3. KLYX doit distinguer clairement ce qui est proposé, ce qui a été exécuté et ce qui a réellement été vérifié.

Le mot *universel* décrit l'ambition de couvrir de nombreux domaines de la vie quotidienne avec un même assistant. Il ne signifie ni que KLYX sait tout faire dès le lancement, ni qu'il peut agir sans limites.

---

## 2. Le problème que KLYX résout

Les tâches quotidiennes sont dispersées entre de nombreux sites, applications, prestataires, documents, messages et démarches. L'utilisateur doit souvent :
- comprendre par où commencer ;
- rechercher et comparer des informations ;
- répéter son contexte dans plusieurs outils ;
- organiser les étapes et les échéances ;
- préparer des documents ou des demandes ;
- contacter plusieurs interlocuteurs ;
- vérifier que le travail a réellement été fait.

KLYX doit réduire cette fragmentation. L'utilisateur exprime un objectif dans un seul espace ; l'assistant coordonne les étapes nécessaires au lieu de lui demander de maîtriser lui-même chaque outil.

La valeur de KLYX n'est donc pas le nombre d'outils connectés. C'est la capacité à mener une mission utile à son terme avec moins de travail, moins d'incertitude et un niveau de confiance vérifiable.

---

## 3. Le modèle mental du produit

L'unité centrale de KLYX est la **mission**.

Une mission est un objectif que l'utilisateur veut atteindre. Elle possède un contexte, des contraintes, un plan, des étapes, des autorisations, des résultats et des preuves.

Le cycle standard d'une mission est :

1. **Comprendre** — identifier le résultat attendu, le contexte, les préférences et les contraintes.
2. **Clarifier** — poser uniquement les questions nécessaires pour éviter une mauvaise exécution.
3. **Planifier** — découper le résultat en étapes ordonnées, avec dépendances, risques et résultats attendus.
4. **Choisir** — sélectionner les capacités nécessaires parmi un catalogue contrôlé.
5. **Autoriser** — vérifier l'identité, les droits, les limites d'usage, le budget et les confirmations requises.
6. **Exécuter** — réaliser les étapes autorisées et suivre leur état.
7. **Vérifier** — contrôler les résultats à partir de sources, d'artefacts ou de reçus indépendants.
8. **Restituer** — présenter ce qui a été fait, ce qui reste à faire, les coûts éventuels et les limites.
9. **Reprendre** — permettre de continuer la mission plus tard ou depuis un autre appareil.

Toutes les demandes ne nécessitent pas une mission complète. Une question simple peut recevoir une réponse directe. KLYX doit créer ou reprendre une mission lorsque le besoin implique plusieurs étapes, une coordination, une exécution ou un suivi.

### Résultat attendu

À la fin d'une mission, l'utilisateur doit pouvoir répondre à quatre questions :
- Qu'est-ce qui a été accompli ?
- Qu'est-ce qui ne l'a pas été ?
- Sur quelles preuves repose le résultat ?
- Quelle est la prochaine action, et qui doit l'effectuer ?

Une formulation convaincante de l'IA ne constitue jamais une preuve d'exécution.

---

## 4. Les domaines que KLYX doit pouvoir couvrir

KLYX est transversal. Les domaines ci-dessous forment le champ fonctionnel visé ; ils ne constituent pas une promesse que chaque service est déjà construit.

| Domaine | Résultats que KLYX doit aider à obtenir |
|---|---|
| Recherche et information | Rechercher, ouvrir et synthétiser des sources fiables ; répondre avec références et limites. |
| Comparaison et achats | Définir les critères, comparer des produits ou offres, vérifier les informations utiles et préparer une décision. |
| Documents et démarches | Lire les informations fournies, préparer des documents, expliquer les étapes et organiser un dossier. |
| Organisation personnelle | Planifier des tâches, échéances, rendez-vous, déplacements et événements. |
| Coordination de services | Identifier des solutions, comparer des prestataires, demander des devis et coordonner une intervention. |
| Études et apprentissage | Organiser les révisions, expliquer, produire des exercices et suivre les objectifs d'apprentissage. |
| Projets et activités | Transformer une idée en plan, tâches, échéances, ressources, budgets et points de contrôle. |
| Travail et activité professionnelle | Préparer des contenus, structurer des processus et assister les opérations autorisées. |

Les fonctionnalités historiques de marketplace — recherche de prestataires, réservation, messagerie et paiement — deviennent des capacités utilisables par KLYX lorsqu'elles servent une mission. Elles ne doivent plus définir l'identité du produit, son inscription ou son écran principal.

KLYX doit privilégier des capacités réutilisables entre domaines plutôt que créer une application distincte pour chaque catégorie de besoin.

---

## 5. À quoi doit ressembler l'expérience utilisateur

### Le point d'entrée

L'accueil est un espace de conversation central. L'utilisateur peut formuler directement son besoin, sans devoir choisir au préalable une catégorie de service, un rôle « client/prestataire » ou un module technique.

### L'espace de mission

Quand une mission est nécessaire, KLYX présente de façon lisible :
- l'objectif compris ;
- les contraintes retenues ;
- le plan et les étapes ;
- l'état d'avancement ;
- les questions ou décisions qui attendent l'utilisateur ;
- les autorisations demandées ;
- les résultats, sources et documents produits.

L'utilisateur doit pouvoir comprendre ce que KLYX fait sans connaître le nom des API ou des outils utilisés.

### La restitution

La réponse finale sépare clairement :
- **Terminé et vérifié** ;
- **Préparé, mais pas envoyé ou confirmé** ;
- **En attente d'une décision** ;
- **Bloqué ou non vérifiable** ;
- **À poursuivre**.

KLYX ne doit jamais présenter une recherche, une simulation, un brouillon ou une intention comme une opération externe accomplie.

### Principes d'interface

- La conversation est le centre de l'expérience ; les panneaux de mission la complètent.
- L'interface privilégie la clarté, l'espace utile et des choix limités.
- Elle évite les tableaux de bord de marketplace, les collections de cartes inutiles et les menus imposant de connaître les catégories internes.
- Les demandes de confirmation doivent expliquer précisément l'action, sa cible, son coût éventuel et ses conséquences.
- Le langage est compréhensible, direct et adapté à la langue de l'utilisateur.
- La direction visuelle reste sobre : base neutre noir/blanc et bleu de marque `#2563EB`. Le violet n'est pas une couleur de marque KLYX.

---

## 6. Identité, comptes et profils

KLYX repose sur **un compte principal pouvant contenir plusieurs profils**.

- Le compte principal porte l'identité de connexion, la facturation, les achats, les abonnements, les entitlements et les limites globales.
- Les profils représentent des contextes d'utilisation distincts : préférences, missions, paramètres et données autorisées.
- Chaque mission est rattachée au compte principal et au profil qui l'a initiée.
- Les droits sont vérifiés côté serveur pour chaque opération ; changer de profil ne doit pas permettre d'accéder aux données d'un autre profil.
- Les achats et abonnements restent rattachés au compte principal, même lorsque plusieurs profils sont utilisés.

Les profils ne doivent pas devenir des comptes payants séparés par défaut. Les règles exactes de partage et de contrôle des accès devront rester explicites.

---

## 7. Le rôle de l'intelligence artificielle

L'IA est le cerveau de compréhension et de planification de KLYX. Elle peut :
- comprendre une demande exprimée naturellement ;
- détecter les informations manquantes ;
- proposer un plan et expliquer ses choix ;
- sélectionner des capacités référencées ;
- résumer les résultats et signaler les incertitudes.

L'IA **n'est pas l'autorité métier**. Elle ne peut pas :
- inventer une permission ou s'accorder elle-même un accès ;
- appeler un handler arbitraire construit depuis le texte du prompt ;
- contourner les règles de compte, profil, sécurité ou budget ;
- certifier elle-même la réussite d'une action externe ;
- transformer une suggestion en consentement de l'utilisateur.

Les décisions sensibles sont déterministes côté serveur. Les capacités sont enregistrées, typées, limitées et contrôlées. Le modèle propose ; le système autorise, exécute et vérifie.

---

## 8. Confiance, sécurité et contrôle utilisateur

La capacité d'agir rend la confiance indispensable.

### Niveaux d'action

| Niveau | Exemples | Règle produit |
|---|---|---|
| Lecture seule | Recherche, consultation de sources, analyse de fichiers fournis | Autorisée dans le périmètre d'accès accordé ; les sources et limites sont affichées. |
| Préparation sans effet externe | Brouillon, comparaison, plan, formulaire prérempli | KLYX peut préparer le résultat ; il doit le présenter comme un brouillon. |
| Action externe réversible ou engageante | Envoyer un message, réserver, publier, modifier un compte | Présenter l'action précise et obtenir l'autorisation exigée avant l'exécution. |
| Action financière, juridique ou irréversible | Paiement, achat, abonnement, engagement contractuel, suppression définitive | Confirmation explicite, spécifique et informée juste avant l'action ; contrôles serveur supplémentaires. |

Une confirmation ne doit pas être déduite du silence, d'une ancienne préférence ou d'une autorisation donnée pour une autre action. Une approbation doit préciser ce qui va se passer.

### Règles non négociables

- Les actions sensibles ne sont jamais exécutées silencieusement.
- Aucun paiement, abonnement ou coût externe non autorisé.
- Les données ne sont accessibles qu'au compte et au profil autorisés.
- La mémoire est limitée, explicable, contrôlable et fondée sur le consentement applicable.
- Les informations personnelles ne sont pas collectées « au cas où ».
- Les erreurs, limites des sources et résultats incertains sont signalés.
- Les opérations doivent être auditables et protégées contre les doublons.
- En cas d'effet externe ambigu, KLYX vérifie l'état ou demande une intervention humaine au lieu de répéter aveuglément l'action.

La confiance se construit par la transparence et les preuves, pas par des affirmations marketing.

---

## 9. Mémoire et continuité

KLYX doit éviter que l'utilisateur répète constamment les mêmes informations. La mémoire peut retenir les préférences et éléments de contexte utiles à ses missions, dans les limites du consentement et des paramètres de l'utilisateur.

Elle doit :
- être rattachée au bon compte et au bon profil ;
- distinguer les préférences durables du contexte temporaire d'une mission ;
- ne réutiliser que les données pertinentes pour la demande ;
- permettre à l'utilisateur de consulter, corriger ou désactiver son usage ;
- ne pas transférer des données privées d'un profil à un autre sans autorisation ;
- conserver une trace des informations utilisées lorsqu'elles influencent une action.

Une mission persistée doit pouvoir être reprise sur le web et le mobile avec son plan, son historique, ses résultats et ses autorisations encore valides. Une autorisation expirée ou devenue invalide doit être redemandée.

---

## 10. Les plateformes

KLYX vise une expérience cohérente sur :
- **Web** : espace complet de conversation et de gestion des missions.
- **Mobile** : accès rapide, suivi, notifications, capture de documents et reprise des missions.
- **Desktop** : environnement de travail approfondi lorsque les fondations partagées sont stabilisées.

Ces surfaces ne doivent pas devenir trois produits indépendants. Elles partagent les mêmes comptes, profils, missions, capacités, permissions, mémoire, données et règles économiques.

Une mission commencée sur un appareil doit pouvoir être poursuivie sur un autre, sous réserve des permissions et de l'état réel de son exécution.

---

## 11. Modèle économique : principes et hypothèses

Le produit doit être économiquement viable sans faire payer l'utilisateur pour des actions dont le coût n'est pas maîtrisé.

Principes :
- la facturation et les achats sont liés au compte principal ;
- les profils partagent les droits selon les règles explicites du compte ;
- chaque capacité doit avoir un coût mesuré, une unité d'usage et une limite ;
- les coûts des modèles IA, API externes, stockage, notifications, paiement et support doivent être suivis par mission et par capacité ;
- les achats ponctuels ne se renouvellent pas automatiquement ;
- l'utilisateur connaît le prix ou la limite avant une action payante.

**Hypothèses commerciales non validées :** accès gratuit limité, accès ponctuel à une capacité pour une durée de 24 heures et abonnement facultatif. Ces options ne deviennent des règles commerciales qu'après mesure des coûts, tests de demande, analyse des marges et validation du parcours de facturation.

Aucun prix, revenu par mission ou niveau de rentabilité ne doit être présenté comme acquis avant cette validation.

---

## 12. Ce que KLYX ne doit pas devenir

KLYX ne doit pas dériver vers :
- un simple marketplace de prestataires avec un chatbot ajouté ;
- un chatbot qui donne des conseils mais ne sait jamais faire avancer le travail ;
- une collection de mini-applications sans mémoire ni mission communes ;
- un lanceur d'outils qui laisse toute la coordination à l'utilisateur ;
- un agent incontrôlé qui dépense, publie, réserve ou s'engage sans confirmation ;
- un système qui masque ses erreurs ou invente des preuves de réussite ;
- un produit dont la croissance dépend de la collecte excessive de données ;
- trois produits séparés pour le web, le mobile et le desktop.

Les fonctions de marketplace et les anciens flux restent disponibles seulement lorsqu'ils répondent à une mission et que leur réutilisation est sûre.

---

## 13. Mesurer la réussite

### Indicateur directeur

**Taux de missions terminées avec un résultat vérifié.**

Le dénominateur, les catégories de mission, les exclusions et la méthode de vérification doivent être définis pour éviter de gonfler artificiellement cet indicateur. Une mission bloquée ou non vérifiable ne doit pas être comptée comme réussie.

### Indicateurs complémentaires

- délai entre la demande et le premier résultat utile ;
- taux de missions abandonnées ou bloquées ;
- part des étapes terminées sans correction humaine ;
- taux d'erreurs et de résultats inexacts ;
- taux d'actions répétées ou doublonnées ;
- fréquence des interventions humaines ;
- respect des autorisations et incidents de sécurité ;
- coût réel moyen par mission et par domaine ;
- satisfaction après résultat, et non uniquement après la conversation.

Le volume de messages, le nombre d'outils appelés ou le nombre de missions créées ne sont pas des preuves de valeur.

Aucun objectif chiffré ne doit être inventé avant d'avoir une ligne de base fiable.

---

## 14. Ordre de construction et critères de passage

La construction doit suivre des étapes vérifiables. On ne passe pas à l'étape suivante simplement parce qu'une interface ou une démonstration fonctionne.

### Étape A — Fondation de mission
- compte principal et profils correctement scoppés ;
- conversation et mission persistées ;
- contrat de mission structuré ;
- clarification, plan ordonné et états fiables ;
- reprise d'une mission existante.

**Passage :** une demande complexe peut être transformée en plan persistant, validé côté serveur et repris sans perte de contexte.

### Étape B — Première capacité utile et sûre
- capacités enregistrées avec schémas et handlers fixes ;
- première capacité de lecture seule ;
- sources, résultats et artefacts conservés ;
- vérification indépendante du récit du modèle.

**Passage :** une mission de recherche produit un résultat sourcé, reproductible et vérifiable.

### Étape C — Exécution durable
- réutilisation de la file durable existante ;
- idempotence, leases/fencing, retries, DLQ et journalisation ;
- gestion des délais, erreurs, reprises et effets externes ambigus ;
- escalade vers une intervention humaine si nécessaire.

**Passage :** les tâches peuvent être exécutées en arrière-plan et reprises sans doublons ni perte de contrôle.

### Étape D — Mémoire universelle
- préférences neutres et par profil ;
- consentement, contrôle et traçabilité ;
- séparation stricte des données historiques client/prestataire et des missions personnelles.

**Passage :** KLYX réutilise uniquement le contexte pertinent et autorisé.

### Étape E — Continuité et expérience multi-appareils
- mêmes missions et preuves sur web et mobile ;
- notifications utiles et reprise contrôlée ;
- desktop après stabilisation des contrats et de l'expérience partagée.

**Passage :** l'utilisateur peut commencer, suivre et continuer une mission sans rupture de contexte.

### Étape F — Économie et montée en charge
- coûts attribués par mission et capacité ;
- entitlements, quotas et budgets serveur ;
- contrôle des marges, des abus et des échecs ;
- parcours de paiement, remboursements et rapprochement validés en environnement de test avant toute activation réelle.

**Passage :** chaque capacité payante a un coût, une limite, un prix validé et un contrôle financier.

Les opérations de publication, réservation, achat et paiement viennent après les fondations de sécurité, de vérification et de contrôle économique. Aucun ordre de cette charte n'autorise à lui seul un déploiement, une migration de production ou un paiement réel.

---

## 15. Définition de « terminé » pour toute nouvelle capacité

Une capacité n'est pas terminée simplement parce que le bouton existe ou que le modèle produit une réponse.

Avant de la déclarer disponible, il faut au minimum :
1. un problème utilisateur et un résultat attendu clairement définis ;
2. un contrat d'entrée et de sortie typé ;
3. un handler serveur enregistré, borné et non arbitraire ;
4. un périmètre de compte, profil et permissions vérifié ;
5. une classification du risque et une règle de confirmation ;
6. une politique de coût, quota et budget ;
7. une stratégie d'idempotence, timeout, retry et échec ;
8. une méthode indépendante de vérification ;
9. une trace exploitable et une gestion des données conforme ;
10. des tests unitaires, d'intégration, de sécurité et de parcours adaptés ;
11. une intégration dans le cycle normal des missions ;
12. une mesure de qualité et de coût en exploitation.

Tant qu'un de ces points est absent et nécessaire au risque de la capacité, elle doit rester expérimentale, limitée ou indisponible.

---

## 16. Filtre de décision produit

Avant d'ajouter une fonctionnalité, répondre à ces questions :

1. Quel résultat utilisateur concret devient possible ou nettement meilleur ?
2. La fonctionnalité sert-elle plusieurs missions ou crée-t-elle un silo inutile ?
3. Peut-on réutiliser une autorité, un service ou un stockage existant ?
4. Les données, permissions, coûts et effets secondaires sont-ils connus ?
5. Le résultat peut-il être vérifié ?
6. Les erreurs et les cas de reprise sont-ils maîtrisés ?
7. L'expérience reste-t-elle simple pour quelqu'un qui ne connaît pas les outils internes ?
8. La fonctionnalité améliore-t-elle la continuité entre appareils ?

Si une fonctionnalité renforce le marketplace sans améliorer l'assistant, ou ajoute une action sans sécurité ni preuve, elle ne doit pas devenir prioritaire.

---

## 17. Autorité de cette charte et gestion des changements

Cette charte est la référence pour les décisions de direction produit.

En cas de divergence :
1. **Cette charte** détermine ce que KLYX doit devenir et les principes produit non négociables.
2. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md` décrit la traduction technique de cette direction.
3. `docs/KLYX_MASTER_STATE.md` décrit ce qui est effectivement implémenté, ce qui bloque et la prochaine tâche.
4. `docs/KLYX_CONTINUITY_STATE.json` et `docs/KLYX_NEXT_SESSION_PROMPT.md` assurent la continuité opérationnelle entre les sessions.

Une fonctionnalité construite ne modifie pas automatiquement la vision. Une hypothèse commerciale ne devient pas une décision parce qu'elle apparaît dans un écran ou un test.

Toute modification de cette charte doit indiquer :
- la décision modifiée ;
- la raison et le problème utilisateur concerné ;
- les conséquences sur l'expérience, la sécurité, l'architecture et l'économie ;
- les éléments abandonnés ou conservés ;
- la date et la version de la charte.

**Règle finale :** KLYX doit être jugé sur les tâches que les utilisateurs parviennent réellement à accomplir, avec contrôle et preuves — pas sur la quantité de fonctionnalités affichées.
