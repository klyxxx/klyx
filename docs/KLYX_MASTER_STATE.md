# KLYX — MASTER STATE (POINT D'ENTRÉE CANONIQUE)

> Ce fichier est conservé pour compatibilité avec les scripts et anciens prompts de continuité.
> Il ne contient plus une copie périmée de toute l'architecture.

## Sources de vérité actuelles

Lire dans cet ordre :

1. [MASTER BLUEPRINT](product/MASTER_BLUEPRINT.md) — produit, parcours, architecture, données, permissions, commercial, roadmap.
2. [DECISION REGISTER](product/DECISION_REGISTER.md) — décisions, hypothèses et questions ouvertes.
3. [IMPLEMENTATION STATE](product/IMPLEMENTATION_STATE.md) — commit, PR, CI, blocages et statut réel.
4. [REQUIREMENTS TRACEABILITY](product/REQUIREMENTS_TRACEABILITY.md) — exigences et critères de preuve.

## Invariants techniques et sécurité

- automaticExecutionAllowed = false pour les mutations transactionnelles non préautorisées.
- Pas d'action financière, réservation, publication, achat, envoi ou mutation sensible silencieuse.
- Le LLM ne détient ni la vérité métier ni les permissions.
- Pas de seconde queue, de second ledger, d'identité ou mémoire parallèle sans décision approuvée.
- Ne jamais exposer .env.local, tokens ou secrets.
- Les tables server-only restent derrière des frontières serveur authentifiées.
- Stripe LIVE reste DISABLED tant que ses gates et son activation explicite ne sont pas satisfaites.

## Historique du continuity pack 1.0

Le précédent pack daté du 14 août 2026 indiquait l'étape 13.61 comme repère courant et imposait un objectif de développement à 0 €. Ces éléments sont historiques, pas la position produit actuelle. Le test de compatibilité historique du script de continuité recherche encore la chaîne 13.61 ; cette mention est conservée uniquement comme référence historique et ne doit pas déclencher une reprise de l'ancien plan.

## Vérification de code

Exécuter dans le clone local exact de la branche :

~~~powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
~~~

Ne jamais présenter un test non exécuté comme réussi. La continuité automatisée peut produire un snapshot du dépôt, mais le statut produit et les PR doivent être revalidés depuis GitHub.

Dernière mise à jour : 14 décembre 2026.
