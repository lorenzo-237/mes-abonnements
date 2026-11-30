import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AUTH_COOKIE, readSession } from "./auth";

// Utilisateur connecté, sinon redirection vers /login. À appeler dans chaque page et action serveur
// (les actions sont appelables depuis n'importe quelle URL : le proxy seul ne suffit pas).
export async function requireUser(): Promise<number> {
  const value = (await cookies()).get(AUTH_COOKIE)?.value;
  await connection(); // readSession lit l'heure (expiration) : rendu à la requête, jamais au prérendu
  const id = readSession(value);
  if (id === null) redirect("/login");
  return id;
}
