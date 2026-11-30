// Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextPayment, monthlyCents, parseAmountToCents, isFrequency, cardStatus, parseExpiry, formatExpiry, parseTags, parseCardFilter, toggleCardFilter } from "./billing.ts";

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

test("tags libres", () => {
  assert.deepEqual(parseTags("paypal, Lydia,,PayPal "), ["paypal", "Lydia"]);
  assert.deepEqual(parseTags(null), []);
  assert.deepEqual(parseTags(" , "), []);
});

test("filtre de cartes", () => {
  assert.deepEqual([...parseCardFilter("1,4,99,x", [1, 2, 4])], [1, 4]); // 99 et x ignorés
  assert.equal(parseCardFilter(undefined, [1]).size, 0);
  assert.equal(toggleCardFilter(new Set(), [4]), "4");
  assert.equal(toggleCardFilter(new Set([4]), [4]), "");
  assert.equal(toggleCardFilter(new Set([4]), [1, 4]), "1,4"); // compte partiellement actif -> tout le compte
  assert.equal(toggleCardFilter(new Set([1, 4, 7]), [1, 4]), "7"); // compte entièrement actif -> retiré
});
