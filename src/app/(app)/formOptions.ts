import { prisma } from "@/lib/db";
import { cardLabel, cardStatus } from "@/lib/billing";

const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

// Listes proposées dans le formulaire d'abonnement, limitées à l'utilisateur.
export async function subscriptionFormOptions(userId: number) {
  const [cards, used, emails] = await Promise.all([
    prisma.card.findMany({ where: { account: { userId } }, include: { account: true }, orderBy: [{ account: { name: "asc" } }, { expYear: "desc" }] }),
    prisma.subscription.findMany({ where: { userId }, select: { category: true, paidVia: true, store: true } }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
  ]);
  return {
    // Ajout : cartes valides seulement. Modification : toutes, la carte actuelle peut avoir expiré.
    usableCards: cards.filter((c) => cardStatus(c.expMonth, c.expYear) !== "expired").map((c) => ({ id: c.id, label: cardLabel(c) })),
    allCards: cards.map((c) => ({ id: c.id, label: cardLabel(c) })),
    categories: distinct(used.map((u) => u.category)),
    paidVias: distinct(["PayPal", "Lydia", ...used.map((u) => u.paidVia)]),
    stores: distinct(["Google Play", "App Store", "Steam", ...used.map((u) => u.store)]),
    emails,
  };
}
