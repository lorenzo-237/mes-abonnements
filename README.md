# Mes abonnements

Petite app perso (Next.js 16 + Prisma 7 + PostgreSQL) pour suivre ses abonnements :
comptes utilisateur (email + mot de passe, données séparées), comptes bancaires (CIC, Sumeria…) et leurs cartes (4 derniers chiffres + expiration), tags libres (PayPal, Lydia…), fréquence, prochaine échéance,
adresses mail associées (perso, pro, jeux…), total mensuel / annuel par compte et par adresse,
et un onglet Jeux vidéo (emoji, nom, adresse mail, notes).

## Lancer en local

Il faut un PostgreSQL (14+) avec une base et un utilisateur dédiés :

```sql
-- dans psql, en superutilisateur (postgres)
CREATE USER abonnements WITH PASSWORD 'un-vrai-mot-de-passe';
CREATE DATABASE abonnements OWNER abonnements;
```

```bash
cp .env.example .env          # puis renseigne DATABASE_URL et AUTH_SECRET
npm install                   # lance aussi `prisma generate`
npm run db:migrate            # crée les tables (prisma migrate deploy)
npm run dev
```

Pour faire évoluer le schéma : modifier `prisma/schema.prisma` puis `npx prisma migrate dev --name <nom>`
(l'utilisateur doit pouvoir créer une base temporaire : `ALTER USER abonnements CREATEDB;`).

`AUTH_SECRET` signe les cookies de session (16 caractères minimum) : `openssl rand -hex 32`.
Le changer déconnecte tout le monde.

Au premier lancement : crée ton compte sur `/inscription`, puis tes comptes (CIC, Sumeria), ajoute une carte à chacun, puis les abonnements (rattachés à une carte ; le compte en découle).

## Déployer sur le VPS

Installe PostgreSQL (`apt install postgresql`), crée l'utilisateur et la base comme ci-dessus (`sudo -u postgres psql`).

```bash
git clone … && cd abonnements
cp .env.example .env && nano .env      # vrais DATABASE_URL / AUTH_SECRET
npm ci
npm run db:migrate                      # prisma migrate deploy
npm run build
pm2 start ecosystem.config.cjs && pm2 save   # port 4067 (script start de package.json)
```

Mets un reverse proxy HTTPS devant (Caddy : `abos.mondomaine.fr { reverse_proxy localhost:4067 }`).
En production le cookie de session est `secure` : **l'app ne marche qu'en HTTPS**.

Mise à jour : `git pull && npm ci && npm run db:migrate && npm run build && pm2 restart mes-abonnements`.

Scripts d'installation : npm 12+ ne lance que ceux listés dans `allowScripts` (package.json), et pour la version exacte.
Après une mise à jour de `prisma`, relance `npm install-scripts approve prisma @prisma/engines`.

Sauvegarde : `pg_dump -Fc abonnements > abonnements-$(date +%F).dump` en cron ; restauration avec `pg_restore -d abonnements --clean <fichier>`.

## Fonctionnement

- **Date d'un prélèvement** : n'importe quelle date passée ou future d'un prélèvement ; l'app en déduit la prochaine échéance
  (le 31 devient le dernier jour des mois courts).
- **Équiv. / mois** : un abonnement annuel de 12 € compte 1 €/mois dans les totaux.
- **Cartes** : alerte 90 jours avant la fin du mois d'expiration. Quand tu reçois la nouvelle carte, ajoute-la puis
  « Tout basculer » depuis l'ancienne ; une carte sans abonnement peut être supprimée.
- **Actif** décoché : gardé dans la liste mais exclu des totaux.
- **Top 6** : les 6 abonnements les plus chers (en équivalent mensuel, selon le filtre de cartes) ont chacun leur couleur.
- **Souhaite résilier** : affiché en haut de l'accueil avec la date limite (prochain prélèvement) ; « C'est résilié » le passe inactif.
- **Entrées d'argent** (Réglages › Entrées) : ce qui arrive chaque mois sur un compte. Entrée extérieure (salaire,
  remboursement) = ajout seul ; virement depuis un autre de mes comptes = ajouté ici et retiré de l'autre.
  L'accueil affiche par compte : entrées − abonnements − virements sortants = reste (vert / rouge, avec le montant à virer).
- **Accueil par mois** (‹ mois ›) : abonnements en cours ce mois-là, prélèvements qui y tombent, totaux et bilan par compte ;
  marche pour les mois passés comme à venir. Chaque abonnement a un **début** (premier prélèvement suivi) et une **fin**
  facultative ; « Le prix change ? » garde l'ancien prix pour les mois passés.
- **Moyen de paiement** : une carte (nom libre, 4 chiffres facultatifs) ou un prélèvement SEPA directement sur le compte.
- **Démo** : « Essayer la démo » sur la page de connexion crée un compte temporaire rempli de données fictives
  (`src/lib/demo.ts`), supprimé avec ses données après 24 h (purge à chaque connexion ou démo). Limites : 10 démos
  par IP et par heure, 300 démos actives au plus.
- **Modules** (menu ☰ en haut à gauche) : Jeux vidéo pour commencer.
- **Payé via / Plateforme** : deux champs à valeur unique par abonnement (ex. via PayPal, sur Google Play) ;
  chaque répartition tombe juste, sans double comptage. Détail par catégorie, moyen de paiement et plateforme
  en touchant un compte sur l'accueil (`/compte/[id]`).
- **Budget** (onglet) : par compte et par mois, montant alloué aux dépenses du quotidien, saisie rapide par catégorie.
  « Hors budget » = compté (écart, imprévu) ; « Pris sur l'épargne » = compté 0.
- **Crypto** (Réglages › Crypto) : fournisseur, portefeuille, adresse mail, et par crypto la quantité et la dernière valeur en USDT.
- **Adresses mail** : catégorie libre (jeux vidéo, perso, pro, freelance…), regroupées par catégorie.
- **Jeux** : achat unique (prix, date, compte) et/ou abonnements successifs (démarrer, arrêter, reprendre) avec historique
  et total dépensé. L'abonnement en cours d'un jeu apparaît dans le suivi des abonnements.
- Tests des calculs : `npm test`.
