import { prisma } from "@/lib/db";
import { cardStatus } from "@/lib/billing";

const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

export type PaymentOption = { value: string; label: string; account: string; expired: boolean };

// Listes proposées dans le formulaire d'abonnement, limitées à l'utilisateur.
export async function subscriptionFormOptions(userId: number) {
  const [accounts, used, emails] = await Promise.all([
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { cards: { orderBy: { name: "asc" } } } }),
    prisma.subscription.findMany({ where: { userId }, select: { category: true, paidVia: true, store: true } }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
  ]);
  // Par compte : ses cartes, puis le prélèvement SEPA direct sur le compte.
  const payments: PaymentOption[] = accounts.flatMap((a) => [
    ...a.cards.map((c) => ({
      value: `card:${c.id}`,
      label: c.last4 ? `${c.name} •••• ${c.last4}` : c.name,
      account: a.name,
      expired: cardStatus(c.expMonth, c.expYear) === "expired",
    })),
    { value: `account:${a.id}`, label: "Prélèvement SEPA", account: a.name, expired: false },
  ]);
  return {
    payments,
    categories: distinct(used.map((u) => u.category)),
    paidVias: distinct(["PayPal", "Lydia", ...used.map((u) => u.paidVia)]),
    stores: distinct(["Google Play", "App Store", "Steam", ...used.map((u) => u.store)]),
    emails,
  };
}
