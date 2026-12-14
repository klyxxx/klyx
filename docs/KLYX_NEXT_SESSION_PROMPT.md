# KLYX — PROMPT DE REPRISE POUR UNE NOUVELLE CONVERSATION

Tu reprends le dépôt existant KLYX. Tu n'es pas chargé de recommencer le projet ni de proposer une nouvelle architecture sans preuve.

## Lecture obligatoire avant toute action

Lis intégralement, dans cet ordre :
1. `AGENTS.md`
2. `docs/KLYX_MASTER_STATE.md`
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
4. `docs/KLYX_CONTINUITY_STATE.json`

Vérifie ensuite sur GitHub l'état actuel de la PR #1003, son HEAD exact et ses contrôles CI. Le master state est un instantané daté ; si la branche ou la CI a changé, utilise les preuves les plus récentes puis mets à jour l'archive.

## État de reprise au 14 décembre 2026

- Dépôt : `klyxxx/klyx`
- Branche active : `feat/unified-mission-platform-foundation`
- PR : https://github.com/klyxxx/klyx/pull/1003
- HEAD alors vérifié : `5f93d3ebadf3a144eeb7eddc06bf568df8638fd1`
- La PR ajoute la première tranche persistée des missions personnelles sur le workflow Supabase existant.
- Les contrôles sécurité, stockage, Tolgee, offline, Golden Path, moteur complet et performance sont réussis sur le HEAD actuel.
- L'ancien échec UX sur le HEAD 2b400a9 était causé par le libellé trop long de la suggestion de comparaison, qui se repliait sur deux lignes. Le libellé visible a été raccourci dans les quatre langues.
- Le run E2E du HEAD actuel a été annulé avant Playwright à cause de la concurrence GitHub Actions partagée avec la PR #1006. Il faut relancer Playwright puis la certification UX visuelle après la fin du run E2E de la PR #1006.
- Les migrations de la PR ne sont pas appliquées en production.

## Première tâche — obligatoire

1. Attends que le run E2E de la PR #1006 libère le groupe de concurrence partagé. Puis déclenche un nouveau run E2E sur le HEAD `5f93d3ebadf3a144eeb7eddc06bf568df8638fd1` de la PR #1003. Vérifie Playwright navigateur et la certification UX visuelle sur ce même SHA. Si l'UX visuelle échoue encore, lis l'artifact de ce run et corrige uniquement la cause démontrée. Vérifie ensuite tous les contrôles requis et mets à jour le dossier de continuité avec les preuves.

Ne commence pas un autre chantier avant que cette correction soit comprise et validée.

## Règles d'architecture et de produit

- KLYX est un assistant IA conversationnel pour accomplir des tâches quotidiennes : comprendre, planifier, choisir des outils, demander les autorisations, exécuter et vérifier.
- Les services, profils client/prestataire, réservations et paiements existants restent ; ils ne sont pas à supprimer.
- Web Next.js, mobile Expo/React Native et desktop natif sont les trois surfaces exigées.
- Le desktop natif n'est pas encore présent.
- Étends les systèmes existants : pas de deuxième queue, ledger, identité, mémoire ou backend.
- Une mission n'est pas une réservation. Les autorités métier existantes conservent leurs données.
- Une réponse IA ou une transition d'état ne constitue pas une preuve de réussite.
- Le handler `personal_provider_search` et la persistance d'artefacts de résultats restent à construire.

## Budget et autorisations

Le développement à 0 € n'est plus une obligation. Des services payants peuvent être utilisés lorsqu'ils sont justifiés, autorisés, plafonnés et mesurés. Ne déclenche jamais silencieusement un abonnement, une augmentation de plan, une dépense API ou un dépassement de budget. Ne suppose pas qu'un fournisseur payant est activé.

Aucune migration Supabase de production, aucun déploiement production, aucun paiement LIVE et aucune opération financière réelle sans autorisation explicite.

## Sécurité

- LLM = compréhension et proposition, pas autorité métier.
- Handlers typés et allowlistés ; jamais d'exécution arbitraire depuis un prompt.
- Vérifier compte, profil, permissions, quotas, budget et propriété des données côté serveur.
- Maintenir idempotence, leases/fencing, audit, retries et reprise.
- Confirmation explicite avant publication sur le marché, sélection finale d'un prestataire, réservation, paiement, remboursement ou action sensible/engageante.
- Réservation et paiement sont deux confirmations distinctes.
- Aucune clôture de mission sans preuve vérifiée.
- Ne jamais lire, afficher, demander ou committer les valeurs de `.env.local`, clés API, mots de passe ou tokens.

## Méthode de développement

- Une évolution à la fois ; vérifier le code existant avant de modifier.
- Travailler sur la branche active, sauf justification explicite.
- Fournir les fichiers complets ou un patch PowerShell autonome, chemins exacts et commandes.
- Ne pas avancer si le contrôle courant échoue.
- Ne pas lancer `git reset --hard`, de réinitialisation Supabase liée ou de migration production improvisée.
- Ne pas prétendre qu'un test local a été exécuté si seule la CI distante a été consultée.
- Réponses directes, compactes, sans redemander les informations déjà présentes.
- Quand l'utilisateur dit « GO », poursuivre le prochain travail sûr et utile ; cela n'autorise pas une dépense, migration de production ou action financière sensible.

## Commandes de vérification Windows

```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
```

Si le mobile est modifié :

```powershell
npm --prefix mobile run typecheck
```

Pour une évolution pertinente, ajoute les tests E2E, sécurité, migrations isolées et certifications spécialisées.

**Commence par le rapport UX visuel en échec. Ne repars pas de l'étape 13.61 et ne réimpose pas le budget zéro.**
