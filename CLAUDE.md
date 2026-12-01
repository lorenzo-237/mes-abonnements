@AGENTS.md

# Mes abonnements

App perso de suivi d'abonnements, mobile first, en français. Next.js 16 (App Router, Cache Components + Partial Prefetching),
React 19, Prisma 7 + PostgreSQL (adapter `@prisma/adapter-pg`, `DATABASE_URL` dans `.env`), Tailwind 4. Voir README.md pour le lancement et le déploiement.

## Commandes

- `npm run dev` / `npm run build` / `npm test` (node:test sur `src/lib/*.test.ts`) / `npm run lint`
- La base contient de vraies données : tout changement de schéma = **nouvelle migration**, ne plus régénérer l'init.
  Sans droit CREATEDB (pas de shadow DB) : `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
  dans `prisma/migrations/<horodatage>_<nom>/migration.sql`, relire le SQL, puis `npm run db:migrate`.
- `npm run db:migrate` (migrate deploy) ; nouveau changement de schéma : `npx prisma migrate dev --name <nom>` ; `npx prisma generate` (client généré dans `src/generated/prisma`, ne pas éditer)
- Après ajout/déplacement de route : `npx next typegen` (types `PageProps<"/…">`) avant `npx tsc --noEmit`

## Structure

- `src/app/(app)/` : pages connectées avec barre d'onglets (`TabBar.tsx` : `/`, `/budget`, `/config`) et menu latéral
  des modules (☰, `ModulesMenu.tsx`, liste dans `modules.ts` ; premier module : `/jeux`). `/` accepte `?mois=AAAA-MM`. `/config` (réglages,
  sous-onglets via `?onglet=comptes|entrees|crypto|adresses|general`), `/budget?compte=&mois=AAAA-MM`, `/compte/[id]` (détail d'un compte).
  Ajout et modification d'abonnement dans des sheets (`Sheet.tsx`) sur `/` ; jeux : ajout en sheet, modification,
  abonnements (démarrer/arrêter, historique) sur `/jeux/[id]`.
- `Income` : entrées d'argent mensuelles par compte ; `fromAccountId` = virement interne (retiré du compte source).
  Bilan par compte : `accountRecap()` dans `billing.ts`.
- Abonnement de jeu = `Subscription` avec `gameId` ; arrêté = `endedAt` renseigné. Les arrêtés ne s'affichent que sur la fiche du jeu.
- Abonnement : `accountId` toujours renseigné ; `cardId` vide = prélèvement SEPA (champ de formulaire `payment` = "card:ID" | "account:ID").
  `startDate` = début (premier prélèvement suivi), `endedAt` = fin (plus de prélèvement à partir de cette date, vide = en cours) ;
  pas de booléen « actif » : `isEnded()`, `runsIn(mois)`, `paymentsIn(mois)`, filtre Prisma `notEndedOn(jour)`.
  Changement de prix = la ligne se termine et une nouvelle commence (`changePrice`), pour garder l'historique.
- Carte : `name` unique par compte, `last4` facultatif.
- Abonnement : `paidVia` (PayPal…) et `store` (Google Play…) à valeur unique ; répartitions avec `groupSum()` (pas de double comptage).
- Budget : `Budget` (compte + mois "AAAA-MM", unique) et `Expense` ; `budgetSummary()` : hors budget compté, épargne comptée 0.
- Crypto : `CryptoAccount` / `CryptoHolding` (quantité en texte, valeur en centimes d'USDT), suivi seulement.
- Démo : `User.demoUntil` renseigné = compte de démo (mot de passe « ! », jamais valide), créé par `startDemo` avec
  `seedDemo()` (`src/lib/demo.ts`, testé), purgé après expiration ; bandeau `DemoBanner` dans le layout.
  Toute nouvelle fonctionnalité gagne à avoir ses données fictives dans `seedDemo()`.
- Suppressions : `ConfirmButton` (`src/app/ConfirmButton.tsx`) demande confirmation.
- `src/app/login`, `src/app/inscription` : hors du groupe, sans onglets.
- `src/app/actions.ts` : toutes les server actions. `src/lib/billing.ts` : calculs et parseurs (testés).
- `src/lib/auth.ts` : hash scrypt, cookie de session signé HMAC (`AUTH_SECRET`). `src/lib/session.ts` : `requireUser()`.

## Règles à respecter

- **Données par utilisateur** : chaque page et chaque action appelle `requireUser()` et filtre sur `userId`
  (`findFirst`/`updateMany`/`deleteMany` avec `{ id, userId }`, jamais `findUnique({ id })` seul).
  Tout id venant d'un formulaire (carte, adresse mail…) est vérifié comme appartenant à l'utilisateur.
- **Cache Components** : une page qui lit la base, les cookies ou `params`/`searchParams` met ce travail dans un
  composant async sous `<Suspense>` ; le titre de page reste hors du Suspense (coquille statique).
- **Styles** : tokens de couleur dans `src/app/globals.css` (`bg-surface`, `text-muted`, `bg-primary`…, mode sombre auto)
  et classes `.card`, `.btn`, `.btn-ghost`, `.field`, `.chip`. Pas de couleurs Tailwind en dur.
  Tailwind passe par `postcss.config.mjs` (`@tailwindcss/postcss`) : ne pas remettre le loader `@tailwindcss/turbopack`
  (son cache servait un CSS périmé en dev).
- **npm 12** bloque les scripts d'install non listés dans `allowScripts` (package.json, version exacte) :
  après une mise à jour de `prisma`, `npm install-scripts approve …`.
- Textes de l'interface et commentaires en français.
