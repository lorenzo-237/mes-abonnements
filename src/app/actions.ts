"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE, SESSION_DAYS, createSession, hashPassword, isEmail, normalizeEmail, verifyPassword } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { isFrequency, parseAmountToCents, parseExpiry, parseTags } from "@/lib/billing";

const refresh = () => revalidatePath("/", "layout");
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

async function startSession(userId: number) {
  (await cookies()).set(AUTH_COOKIE, createSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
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

export async function login(formData: FormData) {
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

async function assertOwnedCard(cardId: number, userId: number) {
  if (!Number.isInteger(cardId) || !(await prisma.card.findFirst({ where: { id: cardId, account: { userId } } }))) {
    throw new Error("Carte inconnue.");
  }
}

// ---------- Abonnements ----------

async function readSubscription(formData: FormData, userId: number) {
  const name = text(formData, "name");
  const amountCents = parseAmountToCents(text(formData, "amount"));
  const frequency = text(formData, "frequency");
  const startDate = new Date(text(formData, "startDate") + "T00:00:00Z");
  const cardId = Number(formData.get("cardId"));
  if (!name || amountCents === null || !isFrequency(frequency) || isNaN(startDate.getTime())) {
    throw new Error("Formulaire invalide : vérifie le nom, le montant, la fréquence et la date.");
  }
  await assertOwnedCard(cardId, userId);
  return {
    name,
    amountCents,
    frequency,
    startDate,
    cardId,
    emailId: await ownedEmailId(formData, userId),
    tags: parseTags(text(formData, "tags")).join(",") || null,
    active: formData.get("active") === "on", // la case est cochée par défaut dans le formulaire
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
  // Refusé s'il reste des cartes (pour ne rien perdre).
  await prisma.account.deleteMany({ where: { id, userId, cards: { none: {} } } });
  refresh();
}

export async function createCard(accountId: number, formData: FormData) {
  const userId = await requireUser();
  const last4 = text(formData, "last4");
  const exp = parseExpiry(text(formData, "expiry"));
  if (!/^\d{4}$/.test(last4) || !exp) throw new Error("Carte invalide : 4 chiffres et une expiration MM/AAAA.");
  if (!(await prisma.account.findFirst({ where: { id: accountId, userId } }))) throw new Error("Compte inconnu.");
  await prisma.card.create({ data: { last4, ...exp, accountId } });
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
  await assertOwnedCard(toCardId, userId);
  await prisma.subscription.updateMany({ where: { cardId: fromCardId, userId }, data: { cardId: toCardId } });
  refresh();
}

// ---------- Adresses mail suivies ----------

export async function createEmail(formData: FormData) {
  const userId = await requireUser();
  const address = normalizeEmail(text(formData, "address"));
  if (!isEmail(address)) throw new Error("Adresse mail invalide.");
  await prisma.emailAddress.upsert({ where: { userId_address: { userId, address } }, create: { address, userId }, update: {} });
  refresh();
}

// Les abonnements et jeux liés gardent leurs données, sans adresse.
export async function deleteEmail(id: number) {
  const userId = await requireUser();
  await prisma.emailAddress.deleteMany({ where: { id, userId } });
  refresh();
}

// ---------- Jeux vidéo ----------

async function readGame(formData: FormData, userId: number) {
  const name = text(formData, "name");
  if (!name) throw new Error("Le nom du jeu est obligatoire.");
  return {
    name,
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

export async function deleteGame(id: number) {
  const userId = await requireUser();
  await prisma.game.deleteMany({ where: { id, userId } });
  refresh();
  redirect("/jeux");
}
