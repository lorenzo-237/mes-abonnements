// Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession, readSession, hashPassword, verifyPassword, isEmail, normalizeEmail } from "./auth.ts";

process.env.AUTH_SECRET = "secret-de-test-assez-long";

test("session signée", () => {
  const s = createSession(42, 1_000);
  assert.equal(readSession(s, 2_000), 42);
  assert.equal(readSession(s.replace(/^42\./, "1."), 2_000), null); // autre utilisateur : signature invalide
  assert.equal(readSession(s, 1_000 + 91 * 86_400_000), null); // expirée
  assert.equal(readSession("n.importe.quoi", 2_000), null);
  assert.equal(readSession(undefined), null);
});

test("mot de passe haché", () => {
  const h = hashPassword("correct horse");
  assert.ok(verifyPassword("correct horse", h));
  assert.ok(!verifyPassword("mauvais", h));
  assert.notEqual(hashPassword("correct horse"), h); // sel différent
});

test("email", () => {
  assert.equal(normalizeEmail("  Moi@Exemple.FR "), "moi@exemple.fr");
  assert.ok(isEmail("moi@exemple.fr"));
  assert.ok(!isEmail("moi@exemple"));
  assert.ok(!isEmail("moi exemple.fr"));
});
