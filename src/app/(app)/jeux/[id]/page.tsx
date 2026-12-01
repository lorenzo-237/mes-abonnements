import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { FREQUENCIES, formatDate, formatEUR, isFrequency, monthlyCents, nextPayment, paymentsBetween, todayUTC } from "@/lib/billing";
import { deleteGame, startGameSubscription, stopGameSubscription, updateGame } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";
import { Loading } from "../../ui";
import { GameForm } from "../GameForm";
import { subscriptionFormOptions } from "../../formOptions";

export default function EditGamePage({ params }: PageProps<"/jeux/[id]">) {
  return (
    <>
      <Link href="/jeux" className="text-sm font-medium text-primary">← Retour</Link>
      <Suspense fallback={<Loading />}>
        <Edit params={params} />
      </Suspense>
    </>
  );
}

async function Edit({ params }: Pick<PageProps<"/jeux/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const userId = await requireUser();
  const [game, emails, accounts, { usableCards }] = await Promise.all([
    prisma.game.findFirst({
      where: { id, userId },
      include: { purchaseAccount: true, subscriptions: { orderBy: { startDate: "desc" }, include: { card: { include: { account: true } } } } },
    }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    subscriptionFormOptions(userId),
  ]);
  if (!game) notFound();

  const today = todayUTC();
  const history = game.subscriptions
    .filter((s) => isFrequency(s.frequency))
    .map((s) => {
      const f = s.frequency as keyof typeof FREQUENCIES;
      const end = s.endedAt && s.endedAt < today ? s.endedAt : today;
      const payments = paymentsBetween(s.startDate, f, end);
      return { ...s, f, payments, paidCents: payments * s.amountCents };
    });
  const current = history.find((s) => s.active);
  const totalCents = (game.purchaseCents ?? 0) + history.reduce((t, s) => t + s.paidCents, 0);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{game.emoji} {game.name}</h1>

      <section className="card space-y-3 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">Abonnement</h2>
          {totalCents > 0 && <p className="text-sm text-muted">Dépensé : <strong className="text-ink">{formatEUR(totalCents)}</strong></p>}
        </div>

        {current ? (
          <div className="space-y-3 rounded-xl bg-primary-soft p-4">
            <p className="text-2xl font-bold tabular-nums">
              {formatEUR(current.amountCents)} <span className="text-sm font-normal text-muted">{FREQUENCIES[current.f].label.toLowerCase()}</span>
            </p>
            {current.f !== "MONTHLY" && <p className="text-sm font-semibold text-primary">≈ {formatEUR(monthlyCents(current.amountCents, current.f))} /mois</p>}
            <p className="text-sm text-muted">
              Prochain paiement le <strong className="text-ink">{formatDate(nextPayment(current.startDate, current.f))}</strong> · {current.card.account.name} •••• {current.card.last4}
            </p>
            <form action={stopGameSubscription.bind(null, current.id)}>
              <ConfirmButton message={`Arrêter l'abonnement de ${game.name} ? Il restera dans l'historique.`} className="btn btn-ghost text-danger">
                Arrêter l&apos;abonnement
              </ConfirmButton>
            </form>
            <p className="text-xs text-muted">Il apparaît dans le suivi des abonnements : prix, carte et « souhaite résilier » se modifient depuis l&apos;accueil.</p>
          </div>
        ) : usableCards.length === 0 ? (
          <p className="text-sm text-muted">Ajoute une carte dans les <Link href="/config" className="font-semibold text-primary">Réglages</Link> pour suivre un abonnement.</p>
        ) : (
          <form action={startGameSubscription.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
            <p className="text-sm text-muted sm:col-span-2">{history.length > 0 ? "Reprendre un abonnement :" : "Pas d'abonnement en cours. En démarrer un :"}</p>
            <label className="grid gap-1 text-sm font-medium">
              Montant (€)
              <input name="amount" required inputMode="decimal" placeholder="12,99" defaultValue={history[0] ? (history[0].amountCents / 100).toFixed(2).replace(".", ",") : ""} className="field" />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Fréquence
              <select name="frequency" defaultValue={history[0]?.frequency ?? "MONTHLY"} className="field">
                {Object.entries(FREQUENCIES).map(([key, f]) => <option key={key} value={key}>{f.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Date du premier paiement
              <input type="date" name="startDate" required defaultValue={today.toISOString().slice(0, 10)} className="field" />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Carte débitée
              <select name="cardId" required className="field">
                {usableCards.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <button className="btn w-full sm:col-span-2 sm:ml-auto sm:w-auto">{history.length > 0 ? "Reprendre" : "Démarrer"}</button>
          </form>
        )}

        {(history.length > 0 || game.purchaseCents != null) && (
          <div className="space-y-2 border-t border-line pt-3">
            <h3 className="text-sm font-semibold text-muted">Historique</h3>
            <ul className="space-y-2 text-sm">
              {history.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{formatEUR(s.amountCents)} · {FREQUENCIES[s.f].label.toLowerCase()}</p>
                    <p className="text-xs text-muted">
                      du {formatDate(s.startDate)} {s.active ? "à aujourd'hui (en cours)" : s.endedAt ? `au ${formatDate(s.endedAt)}` : "(arrêté)"} · {s.payments} paiement(s)
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{formatEUR(s.paidCents)}</p>
                </li>
              ))}
              {game.purchaseCents != null && (
                <li className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">Achat</p>
                    <p className="text-xs text-muted">
                      {game.purchaseDate ? `le ${formatDate(game.purchaseDate)}` : "date non renseignée"}{game.purchaseAccount && ` · ${game.purchaseAccount.name}`}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{formatEUR(game.purchaseCents)}</p>
                </li>
              )}
            </ul>
          </div>
        )}
      </section>

      <div className="card p-5">
        <GameForm action={updateGame.bind(null, id)} emails={emails} accounts={accounts} values={game} submitLabel="Enregistrer" />
      </div>
      <form action={deleteGame.bind(null, id)} className="card p-4">
        <ConfirmButton message={`Supprimer ${game.name} ? Ses abonnements restent dans le suivi, sans lien avec le jeu.`} className="btn btn-ghost text-danger">
          Supprimer ce jeu
        </ConfirmButton>
      </form>
    </>
  );
}
