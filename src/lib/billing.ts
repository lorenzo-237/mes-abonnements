// Calculs purs (sans Prisma) : fréquences, prochaine échéance, totaux, formatage.

export const FREQUENCIES = {
  WEEKLY: { label: "Hebdomadaire", perYear: 52 },
  MONTHLY: { label: "Mensuel", perYear: 12 },
  QUARTERLY: { label: "Trimestriel", perYear: 4 },
  YEARLY: { label: "Annuel", perYear: 1 },
} as const;

export type Frequency = keyof typeof FREQUENCIES;

export const isFrequency = (f: string): f is Frequency => Object.hasOwn(FREQUENCIES, f);

const MONTHS: Record<Exclude<Frequency, "WEEKLY">, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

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

export const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000);

export const yearlyCents = (amountCents: number, f: Frequency) => amountCents * FREQUENCIES[f].perYear;
export const monthlyCents = (amountCents: number, f: Frequency) => yearlyCents(amountCents, f) / 12;

// Une carte est valable jusqu'à la fin de son mois d'expiration.
export type CardStatus = "expired" | "soon" | "ok";
export function cardStatus(expMonth: number, expYear: number, today = new Date(), soonDays = 90): CardStatus {
  const end = Date.UTC(expYear, expMonth, 1); // 1er jour du mois suivant
  if (today.getTime() >= end) return "expired";
  return end - today.getTime() <= soonDays * 86_400_000 ? "soon" : "ok";
}

export const formatExpiry = (expMonth: number, expYear: number) => `${String(expMonth).padStart(2, "0")}/${expYear}`;

export const cardLabel = (c: { last4: string; expMonth: number; expYear: number; account: { name: string } }) =>
  `${c.account.name} •••• ${c.last4} (exp. ${formatExpiry(c.expMonth, c.expYear)})`;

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

// "12,99" ou "12.99" -> 1299. Renvoie null si invalide.
export function parseAmountToCents(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// "paypal, Lydia,,PayPal " -> ["paypal", "Lydia"] : sans vides ni doublons (casse ignorée), 30 caractères max par tag.
export function parseTags(input: string | null): string[] {
  const seen = new Set<string>();
  return (input ?? "")
    .split(",")
    .map((t) => t.trim().slice(0, 30))
    .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}

// Filtre de cartes dans l'URL (?cartes=1,4). Ids inconnus ignorés ; vide = toutes les cartes.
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
