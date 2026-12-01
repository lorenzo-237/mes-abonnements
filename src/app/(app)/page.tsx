import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import {
  FREQUENCIES, accountRecap, cardStatus, parseCardFilter, topRanks, parseTags, toggleCardFilter, daysFromNow, formatDate, formatEUR, formatExpiry, isFrequency, monthlyCents, nextPayment, yearlyCents,
} from "@/lib/billing";
import { createSubscription, deleteSubscription, markCancelled, updateSubscription } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";
import { SubscriptionForm } from "@/app/SubscriptionForm";
import { Loading, PageTitle, rankStyle, statusChip } from "./ui";
import { Sheet } from "./Sheet";
import { subscriptionFormOptions } from "./formOptions";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <PageTitle>Mes abonnements</PageTitle>
      <Suspense fallback={<Loading />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const userId = await requireUser();
  const [user, allAccounts, subs, incomes, { cartes }, options] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { soonDays: true } }),
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { cards: { orderBy: [{ expYear: "desc" }, { expMonth: "desc" }] } } }),
    // Abonnements de jeux arrêtés : visibles seulement dans l'historique du jeu.
    prisma.subscription.findMany({
      where: { userId, NOT: { gameId: { not: null }, active: false } },
      include: { card: { include: { account: true } }, email: true, game: { select: { emoji: true } } },
    }),
    prisma.income.findMany({ where: { userId } }),
    searchParams,
    subscriptionFormOptions(userId),
  ]);
  const { usableCards, allCards, categories, ...formOptions } = options;
  const addButton =
    usableCards.length === 0 ? (
      <Link href="/config" className="btn shrink-0 px-3 py-1.5 text-sm">Ajouter une carte</Link>
    ) : (
      <Sheet title="Nouvel abonnement" triggerClassName="btn shrink-0 px-3 py-1.5 text-sm" trigger="+ Ajouter">
        <SubscriptionForm action={createSubscription} cards={usableCards} {...formOptions} submitLabel="Ajouter" />
      </Sheet>
    );

  const today = new Date();
  const statusOf = new Map(allAccounts.flatMap((a) => a.cards.map((c) => [c.id, cardStatus(c.expMonth, c.expYear, today, user.soonDays)] as const)));
  const selected = parseCardFilter(cartes, [...statusOf.keys()]);
  const shown = (cardId: number) => selected.size === 0 || selected.has(cardId);
  const accounts = selected.size === 0 ? allAccounts : allAccounts.filter((a) => a.cards.some((c) => shown(c.id)));

  const rows = subs
    .filter((s) => isFrequency(s.frequency) && shown(s.cardId))
    .map((s) => {
      const f = s.frequency as keyof typeof FREQUENCIES;
      return { ...s, f, tagList: parseTags(s.tags), next: nextPayment(s.startDate, f), monthly: monthlyCents(s.amountCents, f), yearly: yearlyCents(s.amountCents, f) };
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || a.next.getTime() - b.next.getTime());

  const active = rows.filter((r) => r.active);
  const sum = (list: typeof rows, k: "monthly" | "yearly") => list.reduce((t, r) => t + r[k], 0);
  const upcoming = active.filter((r) => r.next <= daysFromNow(30));
  const ranks = topRanks(active);
  const toCancel = active.filter((r) => r.wantCancel);
  const emails = Object.entries(Object.groupBy(active.filter((r) => r.email), (r) => r.email!.address)).sort(([a], [b]) => a.localeCompare(b)) as [string, typeof rows][];
  const alerts = accounts
    .flatMap((a) => a.cards.map((c) => ({ ...c, account: a, status: statusOf.get(c.id)! })))
    .filter((c) => c.status !== "ok")
    .map((c) => ({ ...c, activeSubs: active.filter((r) => r.cardId === c.id).length }))
    .filter((c) => c.activeSubs > 0);

  if (subs.length === 0) {
    return (
      <div className="card space-y-4 p-8 text-center">
        <p className="text-muted">
          {usableCards.length === 0 ? "Commence par créer un compte et une carte dans les réglages." : "Aucun abonnement pour l'instant."}
        </p>
        {addButton}
        <CategoryList categories={categories} />
      </div>
    );
  }

  return (
    <>
      {statusOf.size > 1 && <CardFilter accounts={allAccounts} selected={selected} />}
      {rows.length === 0 && <p className="card p-6 text-center text-muted">Aucun abonnement sur ces cartes.</p>}

      {/* À résilier */}
      {toCancel.length > 0 && (
        <section className="card space-y-2 border-warn/50 bg-warn-soft p-4">
          <h2 className="font-bold text-warn">À résilier ({toCancel.length})</h2>
          <ul className="space-y-2">
            {toCancel.map((r) => (
              <li key={r.id} className="flex items-center gap-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.name}</p>
                  <p className="text-xs text-muted">
                    avant le <strong className="text-ink">{formatDate(r.next)}</strong> · {formatEUR(r.amountCents)} ({FREQUENCIES[r.f].label.toLowerCase()})
                  </p>
                </div>
                <form action={markCancelled.bind(null, r.id)}>
                  <button className="btn btn-ghost shrink-0 px-3 py-1.5 text-sm">C&apos;est résilié</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Cartes à changer */}
      {alerts.map((c) => (
        <Link key={c.id} href="/config" className={`block rounded-2xl p-4 text-sm ${statusChip[c.status]}`}>
          <strong>{c.account.name} •••• {c.last4}</strong> {c.status === "expired" ? "a expiré" : "expire"} fin{" "}
          {formatExpiry(c.expMonth, c.expYear)} : {c.activeSubs} abonnement(s) à basculer. <u>Changer de carte →</u>
        </Link>
      ))}

      {/* Totaux */}
      <section className="grid grid-cols-2 gap-4">
        <div className="col-span-2 rounded-2xl bg-primary p-5 text-on-primary">
          <p className="text-sm font-medium opacity-80">Par mois (équivalent)</p>
          <p className="text-4xl font-bold tracking-tight">{formatEUR(sum(active, "monthly"))}</p>
        </div>
        <div className="card p-4">
          <p className="text-sm text-muted">Par an</p>
          <p className="text-2xl font-bold">{formatEUR(sum(active, "yearly"))}</p>
        </div>
        <div className="card p-4">
          <p className="text-sm text-muted">Sous 30 jours</p>
          <p className="text-2xl font-bold">{formatEUR(upcoming.reduce((t, r) => t + r.amountCents, 0))}</p>
          <p className="text-xs text-muted">{upcoming.length} prélèvement(s)</p>
        </div>
      </section>

      {/* Bilan mensuel par compte : entrées − (abonnements + virements vers mes autres comptes) */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Par compte, chaque mois</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {accounts.map((a) => {
            const list = active.filter((r) => r.card.accountId === a.id);
            const tags = parseTags(list.flatMap((r) => r.tagList).join(","));
            const recap = accountRecap(a.id, incomes, sum(list, "monthly"));
            const positive = recap.restCents >= 0;
            return (
              <div key={a.id} className="card space-y-2 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{a.name}</p>
                  <p className="text-xs text-muted">{list.length} abo. · {formatEUR(sum(list, "yearly"))} /an</p>
                </div>
                <p className={`text-3xl font-bold tabular-nums ${positive ? "text-ok" : "text-danger"}`}>
                  {formatEUR(recap.restCents)}<span className="text-sm font-normal text-muted"> reste /mois</span>
                </p>
                <dl className="space-y-0.5 text-sm tabular-nums">
                  <div className="flex justify-between"><dt className="text-muted">Entrées</dt><dd className="text-ok">+ {formatEUR(recap.inCents)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Abonnements</dt><dd>− {formatEUR(recap.subsCents)}</dd></div>
                  {recap.transfersOutCents > 0 && (
                    <div className="flex justify-between"><dt className="text-muted">Virements vers mes comptes</dt><dd>− {formatEUR(recap.transfersOutCents)}</dd></div>
                  )}
                </dl>
                {!positive && (
                  <p className="rounded-xl bg-danger-soft p-2 text-sm text-danger">
                    À virer : <strong>{formatEUR(-recap.restCents)}</strong> par mois pour couvrir les abonnements.
                  </p>
                )}
                {recap.inCents === 0 && (
                  <Link href="/config?onglet=entrees" className="block text-xs font-semibold text-primary">+ Renseigner ce qui entre sur ce compte</Link>
                )}
                {tags.map((t) => (
                  <p key={t} className="text-xs text-muted">
                    dont {t} : {formatEUR(sum(list.filter((r) => r.tagList.some((x) => x.toLowerCase() === t.toLowerCase())), "monthly"))} /mois
                  </p>
                ))}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted">Les abonnements annuels, semestriels… comptent pour leur part mensuelle : ce qui reste couvre aussi leur prochain renouvellement.</p>
      </section>

      {/* Par adresse mail */}
      {emails.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Par adresse mail</h2>
          <ul className="card divide-y divide-line">
            {emails.map(([address, list]) => (
              <li key={address} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{address}</p>
                  <p className="text-xs text-muted">{list.length} abonnement(s) actif(s)</p>
                </div>
                <p className="shrink-0 font-bold tabular-nums">{formatEUR(sum(list, "monthly"))}<span className="text-xs font-normal text-muted"> /mois</span></p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Liste */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Tous les abonnements</h2>
          {addButton}
        </div>
        <CategoryList categories={categories} />
        <ul className="space-y-3">
          {rows.map((r) => {
            const status = statusOf.get(r.cardId)!;
            const rank = ranks.get(r.id);
            return (
              <li key={r.id}>
                <Sheet
                  title={`Modifier « ${r.name} »`}
                  triggerLabel={`Modifier ${r.name}`}
                  triggerClassName={`card flex w-full items-center gap-3 p-3 text-left ${rank ? rankStyle[rank].card : ""} ${r.active ? "" : "opacity-50"}`}
                  trigger={<>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full font-bold ${rank ? rankStyle[rank].avatar : "bg-primary-soft text-primary"}`} aria-hidden>
                    {r.game?.emoji ?? r.name[0]?.toUpperCase()}
                  </span>
                  <span className="block min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{r.name}</span>
                      {rank && <span className="chip shrink-0 bg-surface text-muted">Top {rank}</span>}
                      {r.wantCancel && <span className="chip shrink-0 bg-warn-soft text-warn">à résilier</span>}
                    </span>
                    <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                      {r.card.account.name} •••• {r.card.last4}
                      {status !== "ok" && <span className={`chip ${statusChip[status]}`}>{status === "expired" ? "expirée" : "expire bientôt"}</span>}
                      {r.tagList.map((t) => <span key={t} className="chip bg-primary-soft text-primary">{t}</span>)}
                      {r.category && <span className="chip bg-bg text-muted">{r.category}</span>}
                    </span>
                    {r.email && <span className="block truncate text-xs text-muted">✉ {r.email.address}</span>}
                  </span>
                  <span className="block shrink-0 text-right">
                    <span className="block font-bold tabular-nums">{formatEUR(r.amountCents)}</span>
                    <span className="block text-xs text-muted">{FREQUENCIES[r.f].label}</span>
                    {r.f !== "MONTHLY" && <span className="block text-xs font-semibold tabular-nums text-primary">≈ {formatEUR(r.monthly)} /mois</span>}
                    <span className="block text-xs font-medium tabular-nums">{r.active ? formatDate(r.next) : "Inactif"}</span>
                  </span>
                  </>}
                >
                  <SubscriptionForm action={updateSubscription.bind(null, r.id)} cards={allCards} {...formOptions} values={r} submitLabel="Enregistrer" />
                  <form action={deleteSubscription.bind(null, r.id)} className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    <ConfirmButton message={`Supprimer définitivement « ${r.name} » ?`} className="btn btn-ghost text-danger">Supprimer</ConfirmButton>
                    <span className="text-xs text-muted">Ou décoche « Actif » pour le garder en historique.</span>
                  </form>
                </Sheet>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

type FilterAccount = { id: number; name: string; cards: { id: number; last4: string }[] };

// Filtre par carte ou compte : des liens qui modifient ?cartes=… (rien de coché = tout afficher).
function CardFilter({ accounts, selected }: { accounts: FilterAccount[]; selected: Set<number> }) {
  const href = (ids: number[]) => {
    const next = toggleCardFilter(selected, ids);
    return next ? `/?cartes=${next}` : "/";
  };
  const chip = (on: boolean) => `chip py-1 text-sm ${on ? "bg-primary text-on-primary" : "border border-line bg-surface text-muted"}`;
  return (
    <details open={selected.size > 0} className="card p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Filtrer par carte / compte{selected.size > 0 && <span className="text-primary"> · {selected.size} carte(s)</span>}
      </summary>
      <div className="mt-3 space-y-2">
        {accounts.filter((a) => a.cards.length > 0).map((a) => {
          const ids = a.cards.map((c) => c.id);
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-1.5">
              <Link href={href(ids)} scroll={false} className={chip(ids.every((id) => selected.has(id)))}>{a.name}</Link>
              {a.cards.map((c) => (
                <Link key={c.id} href={href([c.id])} scroll={false} className={chip(selected.has(c.id))}>•••• {c.last4}</Link>
              ))}
            </div>
          );
        })}
        {selected.size > 0 && <Link href="/" scroll={false} className="inline-block text-sm font-semibold text-primary">Tout afficher</Link>}
      </div>
    </details>
  );
}

// Une seule <datalist> pour tous les formulaires de la page (les champs Catégorie la référencent par id).
function CategoryList({ categories }: { categories: string[] }) {
  return (
    <datalist id="categories">
      {categories.map((c) => <option key={c} value={c} />)}
    </datalist>
  );
}
