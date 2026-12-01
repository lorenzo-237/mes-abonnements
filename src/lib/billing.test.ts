// Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextPayment, monthlyCents, parseAmountToCents, isFrequency, cardStatus, parseExpiry, formatExpiry, parseCardFilter, toggleCardFilter, paymentsBetween, topRanks, accountRecap, groupSum, parseQuantity, isMonth, shiftMonth, monthRange, monthOf, budgetSummary, runsIn, paymentsIn, isEnded, paymentKey } from "./billing.ts";

const d = (s: string) => new Date(s + "T00:00:00Z");
const iso = (x: Date) => x.toISOString().slice(0, 10);

test("mensuel : prochaine échéance", () => {
  assert.equal(iso(nextPayment(d("2026-01-15"), "MONTHLY", d("2026-11-30"))), "2026-12-15");
  assert.equal(iso(nextPayment(d("2026-01-30"), "MONTHLY", d("2026-11-30"))), "2026-11-30"); // aujourd'hui inclus
});

test("le 31 ne dérive pas après février", () => {
  assert.equal(iso(nextPayment(d("2026-01-31"), "MONTHLY", d("2026-02-10"))), "2026-02-28");
  assert.equal(iso(nextPayment(d("2026-01-31"), "MONTHLY", d("2026-03-01"))), "2026-03-31");
});

test("annuel, trimestriel, hebdo", () => {
  assert.equal(iso(nextPayment(d("2024-03-10"), "YEARLY", d("2026-11-30"))), "2027-03-10");
  assert.equal(iso(nextPayment(d("2026-01-05"), "QUARTERLY", d("2026-11-30"))), "2027-01-05");
  assert.equal(iso(nextPayment(d("2026-11-23"), "WEEKLY", d("2026-11-30"))), "2026-11-30");
});

test("date future gardée telle quelle", () => {
  assert.equal(iso(nextPayment(d("2027-05-01"), "MONTHLY", d("2026-11-30"))), "2027-05-01");
});

test("totaux et saisie", () => {
  assert.equal(monthlyCents(1200, "YEARLY"), 100);
  assert.equal(parseAmountToCents("12,99"), 1299);
  assert.equal(parseAmountToCents("0.1"), 10);
  assert.equal(parseAmountToCents("abc"), null);
  assert.equal(isFrequency("toString"), false);
});

test("expiration des cartes", () => {
  assert.equal(cardStatus(11, 2026, d("2026-11-30")), "soon"); // encore valable aujourd'hui
  assert.equal(cardStatus(10, 2026, d("2026-11-30")), "expired");
  assert.equal(cardStatus(1, 2027, d("2026-11-30")), "soon");
  assert.equal(cardStatus(2, 2027, d("2026-11-30")), "ok");
  assert.deepEqual(parseExpiry("03/2027"), { expYear: 2027, expMonth: 3 });
  assert.deepEqual(parseExpiry(" 12 / 2030 "), { expYear: 2030, expMonth: 12 });
  assert.equal(parseExpiry("13/2027"), null);
  assert.equal(parseExpiry("03/27"), null);
  assert.equal(parseExpiry("2027-03"), null);
  assert.equal(formatExpiry(3, 2027), "03/2027");
});

test("quantité de crypto", () => {
  assert.equal(parseQuantity(" 0,000451 "), "0.000451");
  assert.equal(parseQuantity("1200"), "1200");
  assert.equal(parseQuantity("1.2.3"), null);
  assert.equal(parseQuantity("-1"), null);
});

test("répartition sans double comptage", () => {
  const subs = [
    { via: "PayPal", c: 500 },
    { via: "paypal ", c: 300 },
    { via: null, c: 1000 },
    { via: "", c: 100 },
  ];
  assert.deepEqual(groupSum(subs, (x) => x.via, (x) => x.c, "Direct"), [
    { label: "Direct", cents: 1100, count: 2 },
    { label: "PayPal", cents: 800, count: 2 },
  ]);
});

test("filtre de cartes", () => {
  assert.deepEqual([...parseCardFilter("1,4,99,x", [1, 2, 4])], [1, 4]); // 99 et x ignorés
  assert.equal(parseCardFilter(undefined, [1]).size, 0);
  assert.equal(toggleCardFilter(new Set(), [4]), "4");
  assert.equal(toggleCardFilter(new Set([4]), [4]), "");
  assert.equal(toggleCardFilter(new Set([4]), [1, 4]), "1,4"); // compte partiellement actif -> tout le compte
  assert.equal(toggleCardFilter(new Set([1, 4, 7]), [1, 4]), "7"); // compte entièrement actif -> retiré
});

test("semestriel", () => {
  assert.equal(iso(nextPayment(d("2026-03-15"), "SEMIANNUAL", d("2026-11-30"))), "2027-03-15");
  assert.equal(monthlyCents(600, "SEMIANNUAL"), 100);
});

test("nombre de prélèvements (historique)", () => {
  assert.equal(paymentsBetween(d("2026-01-10"), "MONTHLY", d("2026-03-10")), 3); // bornes incluses
  assert.equal(paymentsBetween(d("2026-01-10"), "MONTHLY", d("2026-03-09")), 2);
  assert.equal(paymentsBetween(d("2026-05-01"), "MONTHLY", d("2026-04-30")), 0); // pas encore commencé
});

test("top des abonnements les plus chers", () => {
  const rows = [100, 900, 300, 900, 50, 0, 200, 400, 700, 10].map((monthly, id) => ({ id, monthly }));
  const r = topRanks(rows);
  assert.equal(r.get(1), 1);
  assert.equal(r.get(3), 1); // même prix, même rang
  assert.equal(r.get(8), 2);
  assert.equal(r.get(0), 6);
  assert.equal(r.has(4), false);
  assert.equal(r.has(5), false); // gratuit : jamais classé
});

test("bilan d'un compte", () => {
  const CIC = 1, SUMERIA = 2;
  const incomes = [
    { accountId: CIC, fromAccountId: null, amountCents: 200000 }, // salaire
    { accountId: CIC, fromAccountId: null, amountCents: 50000 }, // remboursement loyer
    { accountId: SUMERIA, fromAccountId: CIC, amountCents: 5000 }, // virement CIC -> Sumeria
  ];
  assert.deepEqual(accountRecap(CIC, incomes, 3000), { inCents: 250000, transfersOutCents: 5000, subsCents: 3000, outCents: 8000, restCents: 242000 });
  assert.equal(accountRecap(SUMERIA, incomes, 6000).restCents, -1000); // il manque 10 € par mois
});

test("mois du budget", () => {
  assert.equal(isMonth("2026-12"), true);
  assert.equal(isMonth("2026-13"), false);
  assert.equal(isMonth(undefined), false);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(monthOf(d("2026-12-31")), "2026-12");
  const r = monthRange("2026-12");
  assert.equal(iso(r.gte), "2026-12-01");
  assert.equal(iso(r.lt), "2027-01-01");
});

test("bilan du budget : hors budget compté, épargne à zéro", () => {
  const s = budgetSummary(50000, [
    { amountCents: 10000, offBudget: false, fromSavings: false },
    { amountCents: 30000, offBudget: true, fromSavings: false }, // imprévu
    { amountCents: 80000, offBudget: false, fromSavings: true }, // payé avec l'épargne
  ]);
  assert.deepEqual(s, { allocatedCents: 50000, spentCents: 40000, offBudgetCents: 30000, savingsCents: 80000, restCents: 10000 });
  assert.equal(budgetSummary(10000, [{ amountCents: 15000, offBudget: true, fromSavings: false }]).restCents, -5000);
});

test("abonnement dans le temps : mois en cours et prélèvements du mois", () => {
  const sub = { startDate: d("2026-03-15"), endedAt: null };
  assert.equal(runsIn(sub, "2026-02"), false); // pas encore commencé
  assert.equal(runsIn(sub, "2026-03"), true);
  assert.equal(runsIn(sub, "2030-01"), true);
  assert.deepEqual(paymentsIn(sub, "MONTHLY", "2026-12").map(iso), ["2026-12-15"]);
  assert.deepEqual(paymentsIn(sub, "YEARLY", "2026-12"), []); // l'annuel tombe en mars
  assert.deepEqual(paymentsIn(sub, "YEARLY", "2027-03").map(iso), ["2027-03-15"]);
  assert.equal(paymentsIn(sub, "WEEKLY", "2026-12").length, 4); // dimanches 6, 13, 20, 27

  const ended = { startDate: d("2026-01-10"), endedAt: d("2026-06-01") };
  assert.equal(runsIn(ended, "2026-05"), true);
  assert.equal(runsIn(ended, "2026-06"), false); // fin le 1er : plus rien en juin
  assert.deepEqual(paymentsIn(ended, "MONTHLY", "2026-05").map(iso), ["2026-05-10"]);
  assert.equal(isEnded(ended, d("2026-06-01")), true);
  assert.equal(isEnded(ended, d("2026-05-31")), false);
  assert.equal(isEnded(sub, d("2099-01-01")), false);
});

test("clé de filtre : carte ou SEPA du compte", () => {
  assert.equal(paymentKey({ accountId: 2, cardId: 7 }), 7);
  assert.equal(paymentKey({ accountId: 2, cardId: null }), -2);
});
