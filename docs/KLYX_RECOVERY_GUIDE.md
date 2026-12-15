# KLYX — Guide de récupération et de reprise

## Production incident

For a production outage, security/privacy incident, Supabase/Auth failure, payment/webhook anomaly or data-integrity concern, use:

`docs/operations/KLYX_INCIDENT_RUNBOOK.md`

This recovery guide is primarily for local/project recovery. Do not use local recovery shortcuts as a production incident procedure.

## 1. Source de vérité entre conversations

Lorsqu'une nouvelle conversation ou un nouvel agent reprend KLYX, lui transmettre :
1. `AGENTS.md`
2. `docs/KLYX_MASTER_STATE.md`
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
4. `docs/KLYX_CONTINUITY_STATE.json`
5. `docs/KLYX_NEXT_SESSION_PROMPT.md`

En cas d'urgence, utiliser `docs/KLYX_EMERGENCY_PROMPT.txt`.

Le master state est le résumé canonique, daté. Le dépôt, le HEAD actuel, les PR et les contrôles CI les plus récents restent les preuves finales. Vérifier qu'ils n'ont pas changé depuis la date de l'archive.

## 2. Reprise normale du développement

- Dépôt : `klyxxx/klyx`
- Clone local historique : `C:\Users\fenjo\Documents\klyx`
- Branche de travail connue au 14 décembre 2026 : `feat/unified-mission-platform-foundation`
- PR connue : https://github.com/klyxxx/klyx/pull/1003

Avant de modifier :
- vérifier la branche et le HEAD ;
- vérifier l'état ouvert/fermé/fusionné de la PR ;
- vérifier les contrôles CI sur le dernier HEAD ;
- lire le rapport de toute certification en échec ;
- vérifier les modifications locales et ne pas écraser le travail non committé.

Ne pas reprendre automatiquement un ancien numéro d'étape. Suivre la tâche exacte de `KLYX_MASTER_STATE.md`.

## 3. Incident local ou dépôt endommagé

Ne pas supprimer immédiatement le dépôt local endommagé. Inspecter d'abord :
```powershell
git status --short
git branch --show-current
git rev-parse HEAD
```

Préserver les modifications non committées. En cas de reclonage nécessaire, renommer l'ancien dossier plutôt que le supprimer, puis cloner le dépôt distant dans un nouveau dossier et restaurer uniquement les fichiers locaux nécessaires après vérification.

Après installation :
```powershell
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
```

Si le client mobile est concerné :
```powershell
npm --prefix mobile run typecheck
```

## 4. Protection des secrets

- Ne jamais demander à l'utilisateur de coller `.env.local`.
- Ne jamais afficher les valeurs de variables d'environnement, clés API, tokens, mots de passe ou secrets.
- Ne jamais committer `.env.local`.
- Ne pas recréer une clé à partir de souvenirs ou d'une ancienne conversation.
- Si une clé a été exposée, la considérer comme compromise et la révoquer dans le tableau de bord du fournisseur.
- Documenter les noms de variables uniquement.

## 5. Protection Supabase / production

Les migrations de la PR #1003 n'étaient pas appliquées à Supabase de production au dernier état vérifié.

Ne pas lancer sans demande explicite et plan de migration :
- `supabase db reset --linked`
- `supabase db push --linked`
- `supabase migration repair`
- `supabase migration up --linked`
- `supabase db pull`

Ne jamais confondre une migration présente dans une branche avec une migration appliquée en production. Pas de déploiement production ni Stripe LIVE sans autorisation explicite.

## 6. Sécurité produit

KLYX may automatically perform bounded read-only or reversible work such as research, comparison, sorting options and preparing drafts. A recommendation is not a final decision when the next step has legal, financial or other consequential effects.

Booking and payment remain separate boundaries: confirming a booking must never silently trigger payment.

- Pas de dispatch arbitraire depuis le prompt ; handlers typés et explicitement enregistrés.
- Contrôler côté serveur compte, permissions, budget, quotas, idempotence et appartenance à la mission.
- Les états de workflow doivent rester auditables et protégés par version/lease.
- Aucune mission ne peut être marquée terminée sur la seule affirmation du LLM.
- Confirmation explicite avant publication, réservation, paiement, remboursement, engagement juridique ou toute action externe sensible.
- Réservation et paiement sont des frontières séparées.

## 7. Dépenses

La construction à 0 € n'est plus une contrainte obligatoire. Les fournisseurs payants sont possibles si leur utilité est démontrée et si budget, plafonds, quotas et suivi des coûts sont définis. Ne jamais activer silencieusement un fournisseur payant, un abonnement ou une augmentation de plan. Le mode zéro reste disponible pour les tests sans appels externes.

## 8. Mise à jour du dossier de continuité

Après toute évolution importante :
- actualiser `docs/KLYX_MASTER_STATE.md` ;
- actualiser `docs/KLYX_CONTINUITY_STATE.json` ;
- actualiser les prompts de reprise si la tâche prioritaire change ;
- consigner le nouveau HEAD, la PR, les migrations, les résultats CI et les limites restantes ;
- distinguer clairement : présent dans une branche, fusionné dans main, appliqué en production.

Le rapport généré par `scripts/capture-klyx-continuity.ps1` est un instantané local du dépôt. Ce rapport ne remplace pas le master state et ne doit pas être pris pour un audit de production.
