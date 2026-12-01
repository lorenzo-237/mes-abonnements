"use server";

import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE, SESSION_DAYS, createSession, hashPassword, isEmail, normalizeEmail, verifyPassword } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { DEMO_HOURS, seedDemo } from "@/lib/demo";
import { isFrequency, isMonth, notEndedOn, parseAmountToCents, parseExpiry, parseQuantity, todayUTC } from "@/lib/billing";

const refresh = () => revalidatePath("/", "layout");
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

async function startSession(userId: number, days = SESSION_DAYS) {
  (await cookies()).set(AUTH_COOKIE, createSession(userId, Date.now(), days), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * days,
    path: "/",
  });
}

// ---------- Comptes utilisateur ----------

export async function signup(formData: FormData) {
  const email = normalizeEmail(text(formData, "email"));
  const password = String(formData.get("password") ?? "");
  if (!isEmail(email)) redirect("/inscription?erreur=email");
  if (password.length < 8) redirect("/inscription?erreur=court");
  if (password !== String(formData.get("confirm") ?? "")) redirect("/inscription?erreur=different");
  if (await prisma.user.findUnique({ where: { email } })) redirect("/inscription?erreur=pris");
  const user = await prisma.user.create({ data: { email, passwordHash: hashPassword(password) } });
  await startSession(user.id);
  redirect("/");
}

// ---------- Espace de démo ----------

// shortcut: limite par IP en mémoire (perdue au redémarrage, une seule instance pm2) ; passer en base si plusieurs instances.
const demoStarts = new Map<string, number[]>();
const DEMO_PER_IP_PER_HOUR = 10;
const DEMO_MAX_ACTIVE = 300;

// Supprime les démos expirées (et, par cascade, toutes leurs données).
const purgeDemos = () => prisma.user.deleteMany({ where: { demoUntil: { lt: new Date() } } });

export async function startDemo() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "inconnue";
  const now = Date.now();
  const recent = (demoStarts.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= DEMO_PER_IP_PER_HOUR) redirect("/login?erreur=demo");
  await purgeDemos();
  if ((await prisma.user.count({ where: { demoUntil: { not: null } } })) >= DEMO_MAX_ACTIVE) redirect("/login?erreur=demo");
  demoStarts.set(ip, [...recent, now]);

  const userId = await prisma.$transaction(async (tx) => {
    // Mot de passe « ! » : aucun mot de passe ne correspond, on n'entre que par le cookie de démo.
    const user = await tx.user.create({ data: { email: `demo-${randomUUID()}@demo.invalid`, passwordHash: "!", demoUntil: new Date(now + DEMO_HOURS * 3_600_000) } });
    await seedDemo(tx, user.id, todayUTC());
    return user.id;
  });
  await startSession(userId, DEMO_HOURS / 24); // la session expire avec la démo
  redirect("/");
}

// Quitter la démo pour créer un vrai compte : l'espace de démo est supprimé tout de suite.
export async function leaveDemo() {
  const userId = await requireUser();
  await prisma.user.deleteMany({ where: { id: userId, demoUntil: { not: null } } });
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/inscription");
}

export async function login(formData: FormData) {
  await purgeDemos();
  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(text(formData, "email")) } });
  if (!user || !verifyPassword(String(formData.get("password") ?? ""), user.passwordHash)) redirect("/login?erreur=1");
  await startSession(user.id);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/login");
}

export async function updateSoonDays(formData: FormData) {
  const userId = await requireUser();
  const soonDays = Number(formData.get("soonDays"));
  if (!Number.isInteger(soonDays) || soonDays < 1 || soonDays > 365) throw new Error("Délai invalide : entre 1 et 365 jours.");
  await prisma.user.update({ where: { id: userId }, data: { soonDays } });
  refresh();
}

// ---------- Vérifications d'appartenance ----------

// Adresse mail optionnelle d'un formulaire ; refuse un id qui n'appartient pas à l'utilisateur.
async function ownedEmailId(formData: FormData, userId: number): Promise<number | null> {
  const raw = text(formData, "emailId");
  if (!raw) return null;
  const email = await prisma.emailAddress.findFirst({ where: { id: Number(raw), userId } });
  if (!email) throw new Error("Adresse mail inconnue.");
  return email.id;
}

// Compte optionnel d'un formulaire (champ `key`) ; refuse un id qui n'appartient pas à l'utilisateur.
async function ownedAccountId(formData: FormData, key: string, userId: number): Promise<number | null> {
  const raw = text(formData, key);
  if (!raw) return null;
  const account = await prisma.account.findFirst({ where: { id: Number(raw), userId } });
  if (!account) throw new Error("Compte inconnu.");
  return account.id;
}

async function ownedCard(cardId: number, userId: number) {
  const card = Number.isInteger(cardId) ? await prisma.card.findFirst({ where: { id: cardId, account: { userId } } }) : null;
  if (!card) throw new Error("Carte inconnue.");
  return card;
}

// Moyen de paiement (champ `payment`) : "card:12" = une carte, "account:3" = prélèvement SEPA sur le compte.
async function readPayment(formData: FormData, userId: number): Promise<{ accountId: number; cardId: number | null }> {
  const [kind, raw] = text(formData, "payment").split(":");
  if (kind === "card") {
    const card = await ownedCard(Number(raw), userId);
    return { accountId: card.accountId, cardId: card.id };
  }
  const account = kind === "account" ? await prisma.account.findFirst({ where: { id: Number(raw), userId } }) : null;
  if (!account) throw new Error("Choisis une carte ou un compte.");
  return { accountId: account.id, cardId: null };
}

const readDate = (formData: FormData, key: string) => {
  const raw = text(formData, key);
  return raw ? new Date(raw + "T00:00:00Z") : null;
};

// ---------- Abonnements ----------

// Montant, fréquence, début et moyen de paiement : communs aux abonnements et aux abonnements de jeux.
async function readSchedule(formData: FormData, userId: number) {
  const amountCents = parseAmountToCents(text(formData, "amount"));
  const frequency = text(formData, "frequency");
  const startDate = readDate(formData, "startDate");
  if (amountCents === null || !isFrequency(frequency) || !startDate || isNaN(startDate.getTime())) {
    throw new Error("Formulaire invalide : vérifie le montant, la fréquence et la date de début.");
  }
  return { amountCents, frequency, startDate, ...(await readPayment(formData, userId)) };
}

async function readSubscription(formData: FormData, userId: number) {
  const name = text(formData, "name");
  if (!name) throw new Error("Le nom est obligatoire.");
  const schedule = await readSchedule(formData, userId);
  const endedAt = readDate(formData, "endDate");
  if (endedAt && (isNaN(endedAt.getTime()) || endedAt <= schedule.startDate)) throw new Error("La date de fin doit être après le début.");
  return {
    name,
    ...schedule,
    endedAt,
    emailId: await ownedEmailId(formData, userId),
    paidVia: text(formData, "paidVia").slice(0, 40) || null,
    store: text(formData, "store").slice(0, 40) || null,
    wantCancel: !endedAt && formData.get("wantCancel") === "on",
    category: text(formData, "category") || null,
    notes: text(formData, "notes") || null,
  };
}

export async function createSubscription(formData: FormData) {
  const userId = await requireUser();
  await prisma.subscription.create({ data: { ...(await readSubscription(formData, userId)), userId } });
  refresh();
}

export async function updateSubscription(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.subscription.updateMany({ where: { id, userId }, data: await readSubscription(formData, userId) });
  refresh();
}

// Résiliation faite : l'abonnement se termine aujourd'hui (gardé en historique).
export async function markCancelled(id: number) {
  const userId = await requireUser();
  await prisma.subscription.updateMany({ where: { id, userId }, data: { wantCancel: false, endedAt: todayUTC() } });
  refresh();
}

// Nouveau prix à partir d'une date : l'ancien tarif se termine ce jour-là et un nouveau commence,
// pour que les mois passés gardent leur vrai prix.
export async function changePrice(id: number, formData: FormData) {
  const userId = await requireUser();
  const sub = await prisma.subscription.findFirst({ where: { id, userId } });
  const amountCents = parseAmountToCents(text(formData, "amount"));
  const from = readDate(formData, "from");
  if (!sub || amountCents === null || !from || isNaN(from.getTime())) throw new Error("Nouveau prix invalide : vérifie le montant et la date.");
  if (from <= sub.startDate || (sub.endedAt && from >= sub.endedAt)) throw new Error("La date doit tomber pendant l'abonnement.");
  const copy = { ...sub, id: undefined, createdAt: undefined }; // nouvelle ligne, mêmes réglages
  await prisma.$transaction([
    prisma.subscription.updateMany({ where: { id, userId }, data: { endedAt: from, wantCancel: false } }),
    prisma.subscription.create({ data: { ...copy, amountCents, startDate: from } }),
  ]);
  refresh();
}

export async function deleteSubscription(id: number) {
  const userId = await requireUser();
  await prisma.subscription.deleteMany({ where: { id, userId } });
  refresh();
}

// ---------- Comptes bancaires et cartes ----------

export async function createAccount(formData: FormData) {
  const userId = await requireUser();
  const name = text(formData, "name");
  if (!name) return;
  await prisma.account.upsert({ where: { userId_name: { userId, name } }, create: { name, userId }, update: {} });
  refresh();
}

export async function deleteAccount(id: number) {
  const userId = await requireUser();
  // Refusé s'il reste des cartes ou des abonnements (pour ne rien perdre).
  await prisma.account.deleteMany({ where: { id, userId, cards: { none: {} }, subscriptions: { none: {} } } });
  refresh();
}

function readCard(formData: FormData) {
  const name = text(formData, "name").slice(0, 40);
  const last4 = text(formData, "last4") || null;
  const exp = parseExpiry(text(formData, "expiry"));
  if (!name || (last4 && !/^\d{4}$/.test(last4)) || !exp) throw new Error("Carte invalide : un nom, une expiration MM/AAAA, et 4 chiffres si tu les mets.");
  return { name, last4, ...exp };
}

async function assertCardNameFree(accountId: number, name: string, exceptId?: number) {
  if (await prisma.card.findFirst({ where: { accountId, name, NOT: { id: exceptId } } })) throw new Error(`Une carte « ${name} » existe déjà sur ce compte.`);
}

export async function updateCard(id: number, formData: FormData) {
  const userId = await requireUser();
  const data = readCard(formData);
  const card = await ownedCard(id, userId);
  await assertCardNameFree(card.accountId, data.name, id);
  await prisma.card.update({ where: { id: card.id }, data });
  refresh();
}

export async function createCard(accountId: number, formData: FormData) {
  const userId = await requireUser();
  const data = readCard(formData);
  if (!(await prisma.account.findFirst({ where: { id: accountId, userId } }))) throw new Error("Compte inconnu.");
  await assertCardNameFree(accountId, data.name);
  await prisma.card.create({ data: { ...data, accountId } });
  refresh();
}

export async function deleteCard(id: number) {
  const userId = await requireUser();
  await prisma.card.deleteMany({ where: { id, account: { userId }, subscriptions: { none: {} } } });
  refresh();
}

// Carte renouvelée : bascule tous ses abonnements sur une autre carte.
export async function moveCardSubscriptions(fromCardId: number, formData: FormData) {
  const userId = await requireUser();
  const toCardId = Number(formData.get("toCardId"));
  if (toCardId === fromCardId) return;
  const to = await ownedCard(toCardId, userId);
  await prisma.subscription.updateMany({ where: { cardId: fromCardId, userId }, data: { cardId: to.id, accountId: to.accountId } });
  refresh();
}

// ---------- Entrées d'argent ----------

async function readIncome(formData: FormData, userId: number) {
  const label = text(formData, "label");
  const amountCents = parseAmountToCents(text(formData, "amount"));
  if (!label || amountCents === null) throw new Error("Entrée invalide : vérifie la source et le montant.");
  const accountId = await ownedAccountId(formData, "accountId", userId);
  if (accountId === null) throw new Error("Compte inconnu.");
  const fromAccountId = await ownedAccountId(formData, "fromAccountId", userId);
  if (fromAccountId === accountId) throw new Error("Un virement doit venir d'un autre compte.");
  return { label, amountCents, accountId, fromAccountId, category: text(formData, "category") || null };
}

export async function createIncome(formData: FormData) {
  const userId = await requireUser();
  await prisma.income.create({ data: { ...(await readIncome(formData, userId)), userId } });
  refresh();
}

export async function updateIncome(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.income.updateMany({ where: { id, userId }, data: await readIncome(formData, userId) });
  refresh();
}

export async function deleteIncome(id: number) {
  const userId = await requireUser();
  await prisma.income.deleteMany({ where: { id, userId } });
  refresh();
}

// ---------- Adresses mail suivies ----------

function readEmail(formData: FormData) {
  const address = normalizeEmail(text(formData, "address"));
  if (!isEmail(address)) throw new Error("Adresse mail invalide.");
  return { address, category: text(formData, "category").slice(0, 40) || null };
}

export async function createEmail(formData: FormData) {
  const userId = await requireUser();
  const { address, category } = readEmail(formData);
  await prisma.emailAddress.upsert({ where: { userId_address: { userId, address } }, create: { address, category, userId }, update: { category } });
  refresh();
}

export async function updateEmail(id: number, formData: FormData) {
  const userId = await requireUser();
  const data = readEmail(formData);
  if (await prisma.emailAddress.findFirst({ where: { userId, address: data.address, NOT: { id } } })) throw new Error("Cette adresse existe déjà.");
  await prisma.emailAddress.updateMany({ where: { id, userId }, data });
  refresh();
}

// Les abonnements et jeux liés gardent leurs données, sans adresse.
export async function deleteEmail(id: number) {
  const userId = await requireUser();
  await prisma.emailAddress.deleteMany({ where: { id, userId } });
  refresh();
}

// ---------- Budget du mois ----------

export async function setBudget(formData: FormData) {
  const userId = await requireUser();
  const accountId = await ownedAccountId(formData, "accountId", userId);
  const month = text(formData, "month");
  const amountCents = parseAmountToCents(text(formData, "amount"));
  if (accountId === null || !isMonth(month) || amountCents === null) throw new Error("Budget invalide : vérifie le compte, le mois et le montant.");
  await prisma.budget.upsert({
    where: { accountId_month: { accountId, month } },
    create: { accountId, month, amountCents, userId },
    update: { amountCents },
  });
  refresh();
}

async function readExpense(formData: FormData, userId: number) {
  const amountCents = parseAmountToCents(text(formData, "amount"));
  const category = (text(formData, "categoryOther") || text(formData, "category")).slice(0, 40); // « Autre » saisi l'emporte
  const date = new Date((text(formData, "date") || todayUTC().toISOString().slice(0, 10)) + "T00:00:00Z");
  const accountId = await ownedAccountId(formData, "accountId", userId);
  if (amountCents === null || amountCents === 0 || !category || isNaN(date.getTime()) || accountId === null) {
    throw new Error("Dépense invalide : vérifie le montant, la catégorie et la date.");
  }
  return {
    amountCents,
    category,
    date,
    accountId,
    label: text(formData, "label").slice(0, 80) || null,
    notes: text(formData, "notes") || null,
    offBudget: formData.get("offBudget") === "on",
    fromSavings: formData.get("fromSavings") === "on",
  };
}

export async function createExpense(formData: FormData) {
  const userId = await requireUser();
  await prisma.expense.create({ data: { ...(await readExpense(formData, userId)), userId } });
  refresh();
}

export async function updateExpense(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.expense.updateMany({ where: { id, userId }, data: await readExpense(formData, userId) });
  refresh();
}

export async function deleteExpense(id: number) {
  const userId = await requireUser();
  await prisma.expense.deleteMany({ where: { id, userId } });
  refresh();
}

// ---------- Crypto (suivi seulement) ----------

async function readCryptoAccount(formData: FormData, userId: number) {
  const provider = text(formData, "provider");
  if (!provider) throw new Error("Le fournisseur est obligatoire.");
  return {
    provider,
    wallet: text(formData, "wallet") || "Spot",
    notes: text(formData, "notes") || null,
    emailId: await ownedEmailId(formData, userId),
  };
}

export async function createCryptoAccount(formData: FormData) {
  const userId = await requireUser();
  await prisma.cryptoAccount.create({ data: { ...(await readCryptoAccount(formData, userId)), userId } });
  refresh();
}

export async function updateCryptoAccount(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.cryptoAccount.updateMany({ where: { id, userId }, data: await readCryptoAccount(formData, userId) });
  refresh();
}

export async function deleteCryptoAccount(id: number) {
  const userId = await requireUser();
  await prisma.cryptoAccount.deleteMany({ where: { id, userId } });
  refresh();
}

function readHolding(formData: FormData) {
  const symbol = text(formData, "symbol").toUpperCase().slice(0, 15);
  const quantity = parseQuantity(text(formData, "quantity"));
  const value = text(formData, "value");
  const valueUsdtCents = value ? parseAmountToCents(value) : null;
  if (!symbol || quantity === null || (value && valueUsdtCents === null)) throw new Error("Ligne invalide : vérifie le symbole, la quantité et la valeur.");
  return { symbol, quantity, valueUsdtCents };
}

export async function createHolding(cryptoAccountId: number, formData: FormData) {
  const userId = await requireUser();
  if (!(await prisma.cryptoAccount.findFirst({ where: { id: cryptoAccountId, userId } }))) throw new Error("Compte crypto inconnu.");
  await prisma.cryptoHolding.create({ data: { ...readHolding(formData), cryptoAccountId } });
  refresh();
}

export async function updateHolding(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.cryptoHolding.updateMany({ where: { id, cryptoAccount: { userId } }, data: readHolding(formData) });
  refresh();
}

export async function deleteHolding(id: number) {
  const userId = await requireUser();
  await prisma.cryptoHolding.deleteMany({ where: { id, cryptoAccount: { userId } } });
  refresh();
}

// ---------- Jeux vidéo ----------

async function readGame(formData: FormData, userId: number) {
  const name = text(formData, "name");
  if (!name) throw new Error("Le nom du jeu est obligatoire.");
  const purchase = text(formData, "purchaseAmount");
  const purchaseCents = purchase ? parseAmountToCents(purchase) : null;
  if (purchase && purchaseCents === null) throw new Error("Prix d'achat invalide.");
  const date = text(formData, "purchaseDate");
  const purchaseDate = date ? new Date(date + "T00:00:00Z") : null;
  if (purchaseDate && isNaN(purchaseDate.getTime())) throw new Error("Date d'achat invalide.");
  return {
    name,
    purchaseCents,
    purchaseDate,
    purchaseAccountId: await ownedAccountId(formData, "purchaseAccountId", userId),
    emoji: [...text(formData, "emoji")].slice(0, 8).join("") || "🎮",
    notes: text(formData, "notes") || null,
    emailId: await ownedEmailId(formData, userId),
  };
}

export async function createGame(formData: FormData) {
  const userId = await requireUser();
  await prisma.game.create({ data: { ...(await readGame(formData, userId)), userId } });
  refresh();
}

export async function updateGame(id: number, formData: FormData) {
  const userId = await requireUser();
  await prisma.game.updateMany({ where: { id, userId }, data: await readGame(formData, userId) });
  refresh();
  redirect("/jeux");
}

// (Re)démarre un abonnement pour un jeu : nouvelle ligne d'abonnement, l'ancienne reste dans l'historique.
export async function startGameSubscription(gameId: number, formData: FormData) {
  const userId = await requireUser();
  const game = await prisma.game.findFirst({ where: { id: gameId, userId }, include: { subscriptions: { where: notEndedOn(todayUTC()) } } });
  if (!game) throw new Error("Jeu inconnu.");
  if (game.subscriptions.length > 0) throw new Error("Ce jeu a déjà un abonnement en cours.");
  await prisma.subscription.create({ data: { name: game.name, ...(await readSchedule(formData, userId)), category: "Jeux", gameId, userId } });
  refresh();
}

export async function stopGameSubscription(id: number) {
  const userId = await requireUser();
  await prisma.subscription.updateMany({ where: { id, userId, ...notEndedOn(todayUTC()) }, data: { wantCancel: false, endedAt: todayUTC() } });
  refresh();
}

// Les abonnements du jeu sont gardés (sans lien au jeu) : ils restent visibles dans le suivi.
export async function deleteGame(id: number) {
  const userId = await requireUser();
  await prisma.game.deleteMany({ where: { id, userId } });
  refresh();
  redirect("/jeux");
}
