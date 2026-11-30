import { prisma } from "@/lib/db";
import { cardLabel, cardStatus, parseTags } from "@/lib/billing";

// Listes proposées dans le formulaire d'abonnement, limitées à l'utilisateur.
export async function subscriptionFormOptions(userId: number) {
  const [cards, used, emails] = await Promise.all([
    prisma.card.findMany({ where: { account: { userId } }, include: { account: true }, orderBy: [{ account: { name: "asc" } }, { expYear: "desc" }] }),
    prisma.subscription.findMany({ where: { userId }, select: { category: true, tags: true } }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
  ]);
  return {
    // Ajout : cartes valides seulement. Modification : toutes, la carte actuelle peut avoir expiré.
    usableCards: cards.filter((c) => cardStatus(c.expMonth, c.expYear) !== "expired").map((c) => ({ id: c.id, label: cardLabel(c) })),
    allCards: cards.map((c) => ({ id: c.id, label: cardLabel(c) })),
    categories: [...new Set(used.map((u) => u.category).filter((c): c is string => !!c))].sort(),
    tags: parseTags(["PayPal", ...used.map((u) => u.tags)].join(",")),
    emails,
  };
}
