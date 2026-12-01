import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { createGame } from "@/app/actions";
import { Loading, PageTitle, PageTransition } from "../ui";
import { GameForm } from "./GameForm";
import { Sheet } from "../Sheet";
import { FREQUENCIES, formatDate, formatEUR, isFrequency, notEndedOn, todayUTC } from "@/lib/billing";

export default function GamesPage() {
  return (
    <PageTransition>
      <PageTitle>Jeux vidéo</PageTitle>
      <Suspense fallback={<Loading />}>
        <Games />
      </Suspense>
    </PageTransition>
  );
}

async function Games() {
  const userId = await requireUser();
  const [games, emails, accounts] = await Promise.all([
    prisma.game.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { email: true, subscriptions: { where: notEndedOn(todayUTC()) } } }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      {games.length === 0 && (
        <p className="card p-8 text-center text-muted">Aucun jeu pour l&apos;instant. Touche « Nouveau » pour en ajouter un.</p>
      )}
      {games.length > 0 && (
        <ul className="space-y-3">
          {games.map((g) => (
            <li key={g.id}>
              <Link href={`/jeux/${g.id}`} transitionTypes={["nav-forward"]} className="card flex items-start gap-3 p-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-2xl" aria-hidden>{g.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{g.name}</p>
                  {g.email && <p className="truncate text-xs text-muted">✉ {g.email.address}</p>}
                  <p className="flex flex-wrap gap-1 pt-0.5">
                    {g.subscriptions.map((s) => (
                      <span key={s.id} className="chip bg-primary-soft text-primary">
                        Abo. {formatEUR(s.amountCents)} {isFrequency(s.frequency) ? FREQUENCIES[s.frequency].label.toLowerCase() : ""}
                      </span>
                    ))}
                    {g.purchaseCents != null && (
                      <span className="chip bg-bg text-muted">Acheté {formatEUR(g.purchaseCents)}{g.purchaseDate && ` le ${formatDate(g.purchaseDate)}`}</span>
                    )}
                  </p>
                  {g.notes && <p className="mt-1 line-clamp-2 text-sm whitespace-pre-line text-muted">{g.notes}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div aria-hidden className="h-12" /> {/* place pour le bouton flottant */}
      <Sheet
        title="Nouveau jeu"
        triggerClassName="btn fixed right-4 bottom-24 z-10 rounded-full px-5 shadow-lg"
        trigger={<><span aria-hidden className="text-lg leading-none">+</span> Nouveau</>}
      >
        {emails.length === 0 && (
          <p className="text-sm text-muted">
            Astuce : ajoute tes adresses mail dans les <Link href="/config" className="font-semibold text-primary">Réglages</Link> pour les associer à tes jeux.
          </p>
        )}
        <GameForm action={createGame} emails={emails} accounts={accounts} submitLabel="Ajouter" />
        <p className="text-xs text-muted">Un abonnement (mensuel, semestriel…) se démarre depuis la fiche du jeu une fois créé.</p>
      </Sheet>
    </>
  );
}
