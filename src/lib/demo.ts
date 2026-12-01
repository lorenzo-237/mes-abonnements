// Données fictives d'un espace de démo, calées sur la date du jour pour que chaque écran ait quelque chose à montrer :
// alerte de carte, abonnement à résilier, terminé, changement de prix, bilan vert et rouge, budget, jeux, crypto.
import type { Prisma } from "@/generated/prisma/client";
import { addPeriods, monthOf, shiftMonth } from "./billing.ts";

export const DEMO_HOURS = 24;

type Db = Pick<Prisma.TransactionClient, "account" | "card" | "emailAddress" | "income" | "subscription" | "game" | "budget" | "expense" | "cryptoAccount">;

export async function seedDemo(db: Db, userId: number, today: Date) {
  const months = (n: number) => addPeriods(today, "MONTHLY", n); // n < 0 : dans le passé
  const year = today.getUTCFullYear();
  // Jour du mois en cours, `k` jours avant aujourd'hui sans sortir du mois.
  const thisMonthDay = (k: number) => new Date(Date.UTC(year, today.getUTCMonth(), Math.max(1, today.getUTCDate() - k)));
  const exp = (d: Date) => ({ expMonth: d.getUTCMonth() + 1, expYear: d.getUTCFullYear() });

  const courant = await db.account.create({ data: { name: "Compte courant", userId } });
  const enLigne = await db.account.create({ data: { name: "Compte en ligne", userId } });
  const cartePerso = await db.card.create({ data: { name: "Carte perso", last4: "4242", ...exp(months(1)), accountId: courant.id } }); // expire bientôt
  const carteNeuve = await db.card.create({ data: { name: "Carte neuve", ...exp(months(36)), accountId: courant.id } });
  const carteEnLigne = await db.card.create({ data: { name: "Carte en ligne", ...exp(months(24)), accountId: enLigne.id } });
  const perso = await db.emailAddress.create({ data: { address: "perso@exemple.fr", category: "Perso", userId } });
  const jeux = await db.emailAddress.create({ data: { address: "jeux@exemple.fr", category: "Jeux vidéo", userId } });

  for (const income of [
    { label: "Salaire", amountCents: 210000, accountId: courant.id },
    { label: "Remboursement loyer", category: "Loyer", amountCents: 40000, accountId: courant.id },
    { label: "Virement mensuel", amountCents: 3000, accountId: enLigne.id, fromAccountId: courant.id }, // trop peu : bilan en rouge
  ]) await db.income.create({ data: { ...income, userId } });

  const onCard = (card: { id: number; accountId: number }) => ({ accountId: card.accountId, cardId: card.id });
  const sepa = { accountId: courant.id, cardId: null };
  for (const sub of [
    // Hausse de prix : l'ancien tarif reste dans l'historique des mois passés.
    { name: "Netflix", amountCents: 1099, startDate: months(-14), endedAt: months(-4), category: "Streaming", emailId: perso.id, ...onCard(cartePerso) },
    { name: "Netflix", amountCents: 1349, startDate: months(-4), category: "Streaming", emailId: perso.id, ...onCard(cartePerso) },
    { name: "Spotify", amountCents: 1112, startDate: months(-20), category: "Musique", paidVia: "PayPal", ...onCard(carteEnLigne) },
    { name: "Disney+", amountCents: 999, startDate: months(-7), category: "Streaming", wantCancel: true, ...onCard(carteEnLigne) },
    { name: "iCloud+", amountCents: 299, startDate: months(-30), category: "Stockage", store: "App Store", ...onCard(carteEnLigne) },
    { name: "Xbox Game Pass", amountCents: 1499, startDate: months(-6), category: "Jeux", store: "Microsoft Store", emailId: jeux.id, ...onCard(carteEnLigne) },
    { name: "monsite.fr", amountCents: 1200, frequency: "YEARLY", startDate: months(-22), category: "Domaine", ...onCard(carteNeuve) },
    { name: "Microsoft 365", amountCents: 9900, frequency: "YEARLY", startDate: months(-9), category: "Logiciels", ...onCard(carteNeuve) },
    { name: "Box internet", amountCents: 3299, startDate: months(-26), category: "Internet", ...sepa },
    { name: "Forfait mobile", amountCents: 1599, startDate: months(-18), category: "Téléphone", ...sepa },
    { name: "Assurance habitation", amountCents: 4800, frequency: "QUARTERLY", startDate: months(-11), category: "Assurance", ...sepa },
    { name: "Salle de sport", amountCents: 2990, startDate: months(-12), endedAt: months(-2), category: "Sport", ...onCard(cartePerso) }, // terminé
  ]) await db.subscription.create({ data: { frequency: "MONTHLY", ...sub, userId } });

  await db.game.create({ data: { name: "Forza Horizon", emoji: "🏎️", purchaseCents: 6999, purchaseDate: months(-8), purchaseAccountId: courant.id, emailId: jeux.id, userId } });
  const wow = await db.game.create({ data: { name: "World of Warcraft", emoji: "🐉", emailId: jeux.id, userId } });
  for (const sub of [
    { amountCents: 1299, startDate: months(-18), endedAt: months(-10) }, // arrêté…
    { amountCents: 1399, startDate: months(-3) }, // …puis repris, plus cher
  ]) await db.subscription.create({ data: { name: wow.name, frequency: "MONTHLY", category: "Jeux", gameId: wow.id, ...sub, ...onCard(carteEnLigne), userId } });

  const month = monthOf(today);
  for (const m of [shiftMonth(month, -1), month]) await db.budget.create({ data: { month: m, amountCents: 60000, accountId: courant.id, userId } });
  const lastMonth = (day: number) => new Date(shiftMonth(month, -1) + `-${String(day).padStart(2, "0")}T00:00:00Z`);
  for (const e of [
    { date: thisMonthDay(0), amountCents: 8540, category: "Courses", label: "Supermarché" },
    { date: thisMonthDay(1), amountCents: 3200, category: "Restaurants", label: "Pizzeria" },
    { date: thisMonthDay(2), amountCents: 5000, category: "Transport", label: "Plein d'essence" },
    { date: thisMonthDay(3), amountCents: 12000, category: "Loisirs", label: "Concert", offBudget: true, notes: "Imprévu, places offertes à un ami" },
    { date: thisMonthDay(4), amountCents: 25000, category: "Maison", label: "Aspirateur", fromSavings: true },
    { date: lastMonth(3), amountCents: 21000, category: "Courses" },
    { date: lastMonth(12), amountCents: 18000, category: "Shopping", label: "Manteau" },
    { date: lastMonth(20), amountCents: 26000, category: "Cadeaux", label: "Anniversaire", offBudget: true },
  ]) await db.expense.create({ data: { ...e, accountId: courant.id, userId } });

  await db.cryptoAccount.create({
    data: {
      provider: "Exchange démo",
      emailId: perso.id,
      userId,
      holdings: {
        create: [
          { symbol: "BTC", quantity: "0.0123", valueUsdtCents: 105000 },
          { symbol: "ETH", quantity: "0.45", valueUsdtCents: 152000 },
          { symbol: "SUSHI", quantity: "120", valueUsdtCents: 12900 },
        ],
      },
    },
  });
}
