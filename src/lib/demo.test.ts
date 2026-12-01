import { test } from "node:test";
import assert from "node:assert/strict";
import { seedDemo } from "./demo.ts";
import { accountRecap, cardStatus, isFrequency, monthOf, monthlyCents, runsIn } from "./billing.ts";

// Faux client Prisma : chaque create renvoie la donnée avec un id, et on garde tout pour vérifier.
function fakeDb() {
  let id = 0;
  const rows: Record<string, Record<string, unknown>[]> = {};
  const model = (name: string) => ({
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: ++id, ...data };
      (rows[name] ??= []).push(row);
      return row;
    },
  });
  const names = ["account", "card", "emailAddress", "income", "subscription", "game", "budget", "expense", "cryptoAccount"];
  return { db: Object.fromEntries(names.map((n) => [n, model(n)])) as never, rows };
}

test("démo : chaque écran a quelque chose à montrer", async () => {
  const today = new Date("2026-12-01T00:00:00Z");
  const { db, rows } = fakeDb();
  await seedDemo(db, 7, today);
  type Sub = { name: string; accountId: number; amountCents: number; frequency: string; startDate: Date; endedAt?: Date; wantCancel?: boolean; userId: number };
  const subs = rows.subscription as unknown as Sub[];
  const month = monthOf(today);

  assert.ok(subs.every((s) => s.userId === 7 && isFrequency(s.frequency)));
  assert.ok(subs.some((s) => s.wantCancel), "un abonnement à résilier");
  assert.ok(subs.some((s) => s.endedAt && !runsIn({ startDate: s.startDate, endedAt: s.endedAt }, month)), "un abonnement terminé");
  const netflix = subs.filter((s) => s.name === "Netflix");
  assert.equal(netflix[0].endedAt!.getTime(), netflix[1].startDate.getTime(), "changement de prix sans trou");

  const cards = rows.card as unknown as { expMonth: number; expYear: number }[];
  assert.ok(cards.some((c) => cardStatus(c.expMonth, c.expYear, today) === "soon"), "une carte expire bientôt");

  // Bilan : un compte en vert, l'autre en rouge (montant à virer).
  const incomes = rows.income as unknown as { accountId: number; fromAccountId?: number; amountCents: number }[];
  const flows = incomes.map((i) => ({ ...i, fromAccountId: i.fromAccountId ?? null }));
  const rests = (rows.account as { id: number }[]).map((a) => {
    const running = subs.filter((s) => s.accountId === a.id && runsIn({ startDate: s.startDate, endedAt: s.endedAt ?? null }, month));
    const monthly = running.reduce((t, s) => t + monthlyCents(s.amountCents, s.frequency as "MONTHLY"), 0);
    return accountRecap(a.id, flows, monthly).restCents;
  });
  assert.ok(rests.some((r) => r > 0) && rests.some((r) => r < 0), `bilans : ${rests}`);

  const expenses = rows.expense as unknown as { date: Date; offBudget?: boolean; fromSavings?: boolean }[];
  assert.ok(expenses.filter((e) => monthOf(e.date) === month).length >= 5, "des dépenses ce mois-ci");
  assert.ok(expenses.some((e) => e.offBudget) && expenses.some((e) => e.fromSavings));
});
