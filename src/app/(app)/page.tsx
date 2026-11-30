import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import {
  FREQUENCIES, cardStatus, parseCardFilter, parseTags, toggleCardFilter, daysFromNow, formatDate, formatEUR, formatExpiry, isFrequency, monthlyCents, nextPayment, yearlyCents,
} from "@/lib/billing";
import { createSubscription, deleteSubscription, updateSubscription } from "@/app/actions";
import { SubscriptionForm } from "@/app/SubscriptionForm";
import { Loading, PageTitle, statusChip } from "./ui";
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
  const [user, allAccounts, subs, { cartes }, options] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { soonDays: true } }),
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { cards: { orderBy: [{ expYear: "desc" }, { expMonth: "desc" }] } } }),
    prisma.subscription.findMany({ where: { userId }, include: { card: { include: { account: true } }, email: true } }),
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
  const accounts = allAccounts.filter((a) => a.cards.some((c) => shown(c.id)));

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

      {/* Par compte */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Par compte</h2>
        <div className="grid grid-cols-2 gap-4">
          {accounts.map((a) => {
            const list = active.filter((r) => r.card.accountId === a.id);
            const tags = parseTags(list.flatMap((r) => r.tagList).join(","));
            return (
              <div key={a.id} className="card p-4">
                <p className="font-semibold">{a.name}</p>
                <p className="text-xl font-bold">{formatEUR(sum(list, "monthly"))}<span className="text-sm font-normal text-muted"> /mois</span></p>
                <p className="text-xs text-muted">{formatEUR(sum(list, "yearly"))} /an · {list.length} abo.</p>
                {tags.map((t) => (
                  <p key={t} className="text-xs text-muted">
                    dont {t} : {formatEUR(sum(list.filter((r) => r.tagList.some((x) => x.toLowerCase() === t.toLowerCase())), "monthly"))} /mois
                  </p>
                ))}
              </div>
            );
          })}
        </div>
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
            return (
              <li key={r.id}>
                <Sheet
                  title={`Modifier « ${r.name} »`}
                  triggerLabel={`Modifier ${r.name}`}
                  triggerClassName={`card flex w-full items-center gap-3 p-3 text-left ${r.active ? "" : "opacity-50"}`}
                  trigger={<>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary" aria-hidden>
                    {r.name[0]?.toUpperCase()}
                  </span>
                  <span className="block min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.name}</span>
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
                    <span className="block text-xs font-medium tabular-nums">{r.active ? formatDate(r.next) : "Inactif"}</span>
                  </span>
                  </>}
                >
                  <SubscriptionForm action={updateSubscription.bind(null, r.id)} cards={allCards} {...formOptions} values={r} submitLabel="Enregistrer" />
                  <form action={deleteSubscription.bind(null, r.id)} className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    <button className="btn btn-ghost text-danger">Supprimer</button>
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
