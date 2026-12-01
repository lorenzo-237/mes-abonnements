import { cookies } from "next/headers";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE, readSession } from "@/lib/auth";
import { leaveDemo } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";

// Bandeau affiché seulement dans un espace de démo, avec le temps restant avant suppression.
export async function DemoBanner() {
  const value = (await cookies()).get(AUTH_COOKIE)?.value;
  await connection(); // lit l'heure
  const userId = readSession(value);
  if (userId === null) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { demoUntil: true } });
  if (!user?.demoUntil) return null;
  const hours = Math.max(1, Math.ceil((user.demoUntil.getTime() - Date.now()) / 3_600_000));
  return (
    <form action={leaveDemo} className="flex items-center gap-3 rounded-2xl bg-warn-soft p-3 text-sm text-warn">
      <p className="min-w-0 flex-1">
        🧪 <strong>Mode démo</strong> : données fictives, tout est modifiable. Effacé dans {hours} h.
      </p>
      <ConfirmButton message="Quitter la démo pour créer ton compte ? L'espace de démo sera effacé." className="btn shrink-0 px-3 py-1.5 text-sm">Créer mon compte</ConfirmButton>
    </form>
  );
}
