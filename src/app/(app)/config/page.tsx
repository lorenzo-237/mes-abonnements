import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { cardLabel, cardStatus, formatExpiry } from "@/lib/billing";
import { createAccount, createCard, createEmail, deleteAccount, deleteCard, deleteEmail, logout, moveCardSubscriptions, updateSoonDays } from "@/app/actions";
import { Loading, PageTitle, statusChip } from "../ui";

export default function ConfigPage() {
  return (
    <>
      <PageTitle>Réglages</PageTitle>
      <Suspense fallback={<Loading />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const userId = await requireUser();
  const [user, accounts, emails] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, soonDays: true } }),
    prisma.account.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      include: { cards: { orderBy: [{ expYear: "desc" }, { expMonth: "desc" }], include: { _count: { select: { subscriptions: true } } } } },
    }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, include: { _count: { select: { subscriptions: true, games: true } } } }),
  ]);
  const allCards = accounts.flatMap((a) =>
    a.cards.map((c) => ({ ...c, status: cardStatus(c.expMonth, c.expYear, new Date(), user.soonDays), label: cardLabel({ ...c, account: a }) })),
  );

  return (
    <>
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Adresses mail</h2>
      <div className="card divide-y divide-line">
        {emails.length === 0 && <p className="p-4 text-sm text-muted">Ajoute tes adresses (perso, pro, jeux…) pour les associer à tes abonnements et à tes jeux.</p>}
        {emails.map((e) => (
          <div key={e.id} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{e.address}</p>
              <p className="text-xs text-muted">{e._count.subscriptions} abonnement(s) · {e._count.games} jeu(x)</p>
            </div>
            <form action={deleteEmail.bind(null, e.id)}>
              <button className="text-sm font-medium text-danger" aria-label={`Supprimer ${e.address}`}>Supprimer</button>
            </form>
          </div>
        ))}
        <form action={createEmail} className="flex items-end gap-2 p-3">
          <input type="email" name="address" required placeholder="nouvelle@adresse.fr" aria-label="Nouvelle adresse mail" className="field" />
          <button className="btn shrink-0">Ajouter</button>
        </form>
      </div>
    </section>

    <section className="space-y-4">
      <h2 className="text-lg font-bold">Comptes et cartes</h2>
      {accounts.map((a) => (
        <div key={a.id} className="card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="font-bold">{a.name}</p>
            {a.cards.length === 0 && (
              <form action={deleteAccount.bind(null, a.id)}><button className="text-sm font-medium text-danger">Supprimer</button></form>
            )}
          </div>

          <ul className="space-y-2">
            {allCards.filter((c) => c.accountId === a.id).map((c) => {
              const others = allCards.filter((o) => o.id !== c.id);
              return (
                <li key={c.id} className="space-y-2 rounded-xl bg-bg p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">•••• {c.last4}</span>
                    <span className={`chip ${statusChip[c.status]}`}>
                      {c.status === "expired" ? "expirée" : "exp."} {formatExpiry(c.expMonth, c.expYear)}
                    </span>
                    <span className="text-xs text-muted">{c._count.subscriptions} abo.</span>
                    {c._count.subscriptions === 0 && (
                      <form action={deleteCard.bind(null, c.id)} className="ml-auto"><button className="text-sm font-medium text-danger">Supprimer</button></form>
                    )}
                  </div>
                  {c._count.subscriptions > 0 && c.status !== "ok" && others.length > 0 && (
                    <form action={moveCardSubscriptions.bind(null, c.id)} className="flex gap-2">
                      <select name="toCardId" aria-label="Nouvelle carte" className="field py-1.5 text-sm">
                        {others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                      <button className="btn shrink-0 px-3 py-1.5 text-sm">Tout basculer</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>

          <form action={createCard.bind(null, a.id)} className="flex items-end gap-2">
            <label className="grid w-24 gap-1 text-sm font-medium">
              4 derniers
              <input name="last4" required pattern="\d{4}" maxLength={4} inputMode="numeric" placeholder="1234" className="field" />
            </label>
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
              Expiration
              <input name="expiry" required placeholder="MM/AAAA" maxLength={7} pattern="(0[1-9]|1[0-2])/[0-9]{4}" title="Format MM/AAAA, ex. 03/2027" autoComplete="cc-exp" className="field" />
            </label>
            <button className="btn shrink-0 px-3">+ Carte</button>
          </form>
        </div>
      ))}

      <form action={createAccount} className="card flex items-end gap-2 p-4">
        <label className="grid flex-1 gap-1 text-sm font-medium">
          Nouveau compte
          <input name="name" required placeholder="CIC, Sumeria…" className="field" />
        </label>
        <button className="btn shrink-0">Ajouter</button>
      </form>
    </section>

    <section className="space-y-3">
      <h2 className="text-lg font-bold">Alertes</h2>
      <form action={updateSoonDays} className="card flex items-end gap-2 p-4">
        <label className="grid flex-1 gap-1 text-sm font-medium">
          « Expire bientôt » : jours avant la fin de validité d&apos;une carte
          <input type="number" name="soonDays" required min={1} max={365} defaultValue={user.soonDays} inputMode="numeric" className="field" />
        </label>
        <button className="btn shrink-0">Enregistrer</button>
      </form>
    </section>

    <section className="space-y-3">
      <h2 className="text-lg font-bold">Mon compte</h2>
      <form action={logout} className="card flex items-center gap-3 p-4">
        <p className="min-w-0 flex-1 truncate text-sm">Connecté en tant que <strong>{user.email}</strong></p>
        <button className="shrink-0 text-sm font-semibold text-danger">Se déconnecter</button>
      </form>
    </section>
    </>
  );
}
