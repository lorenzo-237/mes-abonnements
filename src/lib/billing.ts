// Calculs purs (sans Prisma) : fréquences, prochaine échéance, totaux, formatage.

export const FREQUENCIES = {
  WEEKLY: { label: "Hebdomadaire", perYear: 52 },
  MONTHLY: { label: "Mensuel", perYear: 12 },
  QUARTERLY: { label: "Trimestriel", perYear: 4 },
  SEMIANNUAL: { label: "Semestriel", perYear: 2 },
  YEARLY: { label: "Annuel", perYear: 1 },
} as const;

export type Frequency = keyof typeof FREQUENCIES;

export const isFrequency = (f: string): f is Frequency => Object.hasOwn(FREQUENCIES, f);

const MONTHS: Record<Exclude<Frequency, "WEEKLY">, number> = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUAL: 6, YEARLY: 12 };

// n-ième échéance après `start`. Le 31 devient le dernier jour des mois courts.
export function addPeriods(start: Date, f: Frequency, n: number): Date {
  if (f === "WEEKLY") return new Date(start.getTime() + n * 7 * 86_400_000);
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + n * MONTHS[f];
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)));
}

// Prochaine échéance à partir d'aujourd'hui (inclus). Toujours recalculée depuis `start` pour ne pas dériver.
export function nextPayment(start: Date, f: Frequency, today = new Date()): Date {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  let n = 0;
  let d = start;
  while (d.getTime() < t) d = addPeriods(start, f, ++n);
  return d;
}

// Nombre de prélèvements entre `start` et `end` inclus (historique d'un abonnement arrêté ou en cours).
export function paymentsBetween(start: Date, f: Frequency, end: Date): number {
  let n = 0;
  while (addPeriods(start, f, n).getTime() <= end.getTime()) n++;
  return n;
}

// Aujourd'hui à minuit UTC, comme les dates saisies dans les formulaires.
export const todayUTC = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

export const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000);

export const yearlyCents = (amountCents: number, f: Frequency) => amountCents * FREQUENCIES[f].perYear;
export const monthlyCents = (amountCents: number, f: Frequency) => yearlyCents(amountCents, f) / 12;

// Rang (1 à 6) des abonnements les plus chers, par prix distinct : deux abonnements au même prix ont la même couleur.
export function topRanks<T extends { id: number; monthly: number }>(rows: T[], count = 6): Map<number, number> {
  const prices = [...new Set(rows.map((r) => r.monthly).filter((m) => m > 0))].sort((a, b) => b - a).slice(0, count);
  return new Map(rows.filter((r) => prices.includes(r.monthly)).map((r) => [r.id, prices.indexOf(r.monthly) + 1]));
}

// Bilan mensuel d'un compte. Une entrée avec fromAccountId est un virement entre mes comptes : elle sort de ce compte-là.
export type IncomeFlow = { accountId: number; fromAccountId: number | null; amountCents: number };
export function accountRecap(accountId: number, incomes: IncomeFlow[], subsMonthlyCents: number) {
  const inCents = incomes.filter((i) => i.accountId === accountId).reduce((t, i) => t + i.amountCents, 0);
  const transfersOutCents = incomes.filter((i) => i.fromAccountId === accountId).reduce((t, i) => t + i.amountCents, 0);
  const outCents = subsMonthlyCents + transfersOutCents;
  return { inCents, transfersOutCents, subsCents: subsMonthlyCents, outCents, restCents: inCents - outCents };
}

// Une carte est valable jusqu'à la fin de son mois d'expiration.
export type CardStatus = "expired" | "soon" | "ok";
export function cardStatus(expMonth: number, expYear: number, today = new Date(), soonDays = 90): CardStatus {
  const end = Date.UTC(expYear, expMonth, 1); // 1er jour du mois suivant
  if (today.getTime() >= end) return "expired";
  return end - today.getTime() <= soonDays * 86_400_000 ? "soon" : "ok";
}

export const formatExpiry = (expMonth: number, expYear: number) => `${String(expMonth).padStart(2, "0")}/${expYear}`;

export const cardLabel = (c: { name: string; last4: string | null; expMonth: number; expYear: number; account: { name: string } }) =>
  `${c.account.name} · ${c.name}${c.last4 ? ` •••• ${c.last4}` : ""} (exp. ${formatExpiry(c.expMonth, c.expYear)})`;

// Moyen de paiement d'un abonnement : une carte, ou un prélèvement SEPA sur le compte.
export const paymentLabel = (s: { account: { name: string }; card: { name: string } | null }) =>
  `${s.account.name} · ${s.card ? s.card.name : "Prélèvement SEPA"}`;

// Clé de filtre d'un moyen de paiement : id de la carte, ou -id du compte pour un prélèvement SEPA.
export const paymentKey = (s: { accountId: number; cardId: number | null }) => s.cardId ?? -s.accountId;

// "03/2027" (MM/AAAA, comme sur la carte) -> { expMonth: 3, expYear: 2027 }
export function parseExpiry(input: string): { expMonth: number; expYear: number } | null {
  const m = /^(\d{2})\s*\/\s*(\d{4})$/.exec(input.trim());
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 2000 || +m[2] > 2100) return null;
  return { expMonth: +m[1], expYear: +m[2] };
}

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const formatEUR = (cents: number) => eur.format(cents / 100);

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
export const formatDate = (d: Date) => dateFmt.format(d);

// ---------- Abonnements dans le temps ----------

// Terminé à cette date : la date de fin est passée (ou c'est aujourd'hui).
export const isEnded = (s: { endedAt: Date | null }, day: Date) => s.endedAt !== null && s.endedAt.getTime() <= day.getTime();

// Filtre Prisma « pas encore terminé à cette date ».
export const notEndedOn = (day: Date) => ({ OR: [{ endedAt: null }, { endedAt: { gt: day } }] });

// En cours pendant le mois : commencé avant sa fin et pas terminé avant son début.
export function runsIn(s: { startDate: Date; endedAt: Date | null }, m: Month): boolean {
  const { gte, lt } = monthRange(m);
  return s.startDate < lt && (s.endedAt === null || s.endedAt > gte);
}

// Dates des prélèvements tombant dans le mois (entre le début et la fin de l'abonnement).
export function paymentsIn(s: { startDate: Date; endedAt: Date | null }, f: Frequency, m: Month): Date[] {
  const { gte, lt } = monthRange(m);
  const dates: Date[] = [];
  for (let n = 0, d = s.startDate; d < lt; d = addPeriods(s.startDate, f, ++n)) {
    if (d >= gte && (s.endedAt === null || d < s.endedAt)) dates.push(d);
  }
  return dates;
}

// ---------- Budget du mois ----------

export type Month = string; // "2026-12"
export const monthOf = (d: Date): Month => d.toISOString().slice(0, 7);
export const isMonth = (m: unknown): m is Month => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function shiftMonth(m: Month, delta: number): Month {
  const [y, mo] = m.split("-").map(Number);
  return monthOf(new Date(Date.UTC(y, mo - 1 + delta, 1)));
}
// Bornes [début, fin) du mois, pour filtrer les dépenses par date.
export const monthRange = (m: Month) => ({ gte: new Date(m + "-01T00:00:00Z"), lt: new Date(shiftMonth(m, 1) + "-01T00:00:00Z") });
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
export const formatMonth = (m: Month) => monthFmt.format(new Date(m + "-01T00:00:00Z"));

// Hors budget : compté (c'est un écart). Pris sur l'épargne : compté 0, affiché à part.
export type ExpenseFlow = { amountCents: number; offBudget: boolean; fromSavings: boolean };
export const countedCents = (e: ExpenseFlow) => (e.fromSavings ? 0 : e.amountCents);
export function budgetSummary(allocatedCents: number, expenses: ExpenseFlow[]) {
  const spentCents = expenses.reduce((t, e) => t + countedCents(e), 0);
  const offBudgetCents = expenses.filter((e) => e.offBudget).reduce((t, e) => t + countedCents(e), 0);
  const savingsCents = expenses.filter((e) => e.fromSavings).reduce((t, e) => t + e.amountCents, 0);
  return { allocatedCents, spentCents, offBudgetCents, savingsCents, restCents: allocatedCents - spentCents };
}

// Quantité de crypto : "0,00451" -> "0.00451" (gardée en texte pour ne perdre aucune décimale). null si invalide.
export function parseQuantity(input: string): string | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? s : null;
}

// "12,99" ou "12.99" -> 1299. Renvoie null si invalide.
export function parseAmountToCents(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Répartition d'une liste par clé (catégorie, moyen de paiement…) : chaque élément compte dans un seul groupe,
// donc la somme des groupes égale le total. Clé vide -> `emptyLabel`. Trié du plus cher au moins cher.
export function groupSum<T>(list: T[], key: (x: T) => string | null, value: (x: T) => number, emptyLabel: string) {
  const groups = new Map<string, { label: string; cents: number; count: number }>();
  for (const x of list) {
    const label = key(x)?.trim() || emptyLabel;
    const id = label.toLowerCase(); // « paypal » et « PayPal » : même groupe
    const g = groups.get(id) ?? { label, cents: 0, count: 0 };
    g.cents += value(x);
    g.count++;
    groups.set(id, g);
  }
  return [...groups.values()].sort((a, b) => b.cents - a.cents);
}

// Filtre de moyens de paiement dans l'URL (?cartes=1,4,-2 ; -2 = SEPA du compte 2, voir paymentKey).
// Clés inconnues ignorées ; vide = tout.
export function parseCardFilter(param: string | string[] | undefined, knownIds: number[]): Set<number> {
  const raw = typeof param === "string" ? param.split(",").map(Number) : [];
  return new Set(raw.filter((id) => knownIds.includes(id)));
}

// Active ces cartes (une carte, ou toutes celles d'un compte) ; si elles le sont déjà toutes, les retire.
export function toggleCardFilter(selected: Set<number>, ids: number[]): string {
  const next = new Set(selected);
  const allOn = ids.every((id) => next.has(id));
  for (const id of ids) if (allOn) next.delete(id); else next.add(id);
  return [...next].sort((a, b) => a - b).join(",");
}
