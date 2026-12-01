import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE = "abo_session";
export const SESSION_DAYS = 90;

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET manquant ou trop court (16 caractères minimum).");
  return s;
};
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("hex");
const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Cookie de session : "userId.expiration.signature". Sans table de sessions : la déconnexion efface le cookie.
// ponytail: une session volée reste valide jusqu'à expiration ; passer à une table Session si besoin de révoquer.
export function createSession(userId: number, now = Date.now(), days = SESSION_DAYS): string {
  const payload = `${userId}.${now + days * 86_400_000}`;
  return `${payload}.${sign(payload)}`;
}

export function readSession(value: string | undefined, now = Date.now()): number | null {
  const [id, exp, sig] = value?.split(".") ?? [];
  if (!id || !exp || !sig || !safeEqual(sig, sign(`${id}.${exp}`)) || Number(exp) < now) return null;
  return Number(id);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  return !!salt && !!hash && safeEqual(scryptSync(password, salt, 64).toString("hex"), hash);
}

export const normalizeEmail = (s: string) => s.trim().toLowerCase();
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 200;
