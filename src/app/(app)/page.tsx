import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import {
  FREQUENCIES, accountRecap, cardStatus, formatDate, formatEUR, formatExpiry, formatMonth, isEnded, isFrequency, isMonth, monthOf, monthRange,
  monthlyCents, nextPayment, parseCardFilter, paymentKey, paymentLabel, paymentsIn, runsIn, shiftMonth, todayUTC, toggleCardFilter, topRanks, yearlyCents,
} from "@/lib/billing";
import { changePrice, createSubscription, deleteSubscription, markCancelled, updateSubscription } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";
import { SubscriptionForm } from "@/app/SubscriptionForm";
import { KNOWN_SERVICES } from "@/app/services";
import { Loading, PageTitle, RecapLines, rankStyle, statusChip, PageTransition } from "./ui";
import { Sheet } from "./Sheet";
import { subscriptionFormOptions } from "./formOptions";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <PageTransition>
      <PageTitle>Mes abonnements</PageTitle>
      <Suspense fallback={<Loading />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const userId = await requireUser();
  const [user, allAccounts, subs, incomes, { cartes, mois }, options] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { soonDays: true } }),
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { cards: { orderBy: { name: "asc" } } } }),
    prisma.subscription.findMany({
      where: { userId },
      include: { account: true, card: true, email: true, game: { select: { emoji: true } } },
    }),
    prisma.income.findMany({ where: { userId } }),
    searchParams,
    subscriptionFormOptions(userId),
  ]);
  const { payments, categories, paidVias, stores, emails: emailOptions } = options;
  const formProps = { payments, emails: emailOptions };
  const addButton =
    allAccounts.length === 0 ? (
      <Link href="/config" className="btn shrink-0 px-3 py-1.5 text-sm">Créer un compte</Link>
    ) : (
      <Sheet title="Nouvel abonnement" triggerClassName="btn shrink-0 px-3 py-1.5 text-sm" trigger="+ Ajouter">
        <SubscriptionForm action={createSubscription} {...formProps} submitLabel="Ajouter" />
      </Sheet>
    );
  const suggestions = <Suggestions categories={categories} paidVias={paidVias} stores={stores} />;

  if (subs.length === 0) {
    return (
      <div className="card space-y-4 p-8 text-center">
        <p className="text-muted">
          {allAccounts.length === 0 ? "Commence par créer un compte (et ses cartes si tu veux) dans les réglages." : "Aucun abonnement pour l'instant."}
        </p>
        {addButton}
        {suggestions}
      </div>
    );
  }

  const today = todayUTC();
  const thisMonth = monthOf(today);
  const month = isMonth(mois) ? mois : thisMonth;
  const isCurrent = month === thisMonth;
  const { gte: monthStart } = monthRange(month);

  // Filtre par moyen de paiement : cartes et prélèvements SEPA (clé -id du compte).
  const statusOf = new Map(allAccounts.flatMap((a) => a.cards.map((c) => [c.id, cardStatus(c.expMonth, c.expYear, today, user.soonDays)] as const)));
  const knownKeys = [...statusOf.keys(), ...allAccounts.map((a) => -a.id)];
  const selected = parseCardFilter(cartes, knownKeys);
  const shown = (key: number) => selected.size === 0 || selected.has(key);
  const accounts = selected.size === 0 ? allAccounts : allAccounts.filter((a) => [...a.cards.map((c) => c.id), -a.id].some(shown));
  const query = (m: string, c = cartes) => {
    const q = new URLSearchParams();
    if (m !== thisMonth) q.set("mois", m);
    if (typeof c === "string" && c) q.set("cartes", c);
    return q.size ? `/?${q}` : "/";
  };

  const all = subs
    .filter((s) => isFrequency(s.frequency) && shown(paymentKey(s)))
    // Abonnements de jeux terminés : visibles seulement dans l'historique du jeu.
    .filter((s) => !(s.gameId && isEnded(s, today)))
    .map((s) => {
      const f = s.frequency as keyof typeof FREQUENCIES;
      return {
        ...s,
        f,
        monthly: monthlyCents(s.amountCents, f),
        yearly: yearlyCents(s.amountCents, f),
        paidThisMonth: paymentsIn(s, f, month),
        next: isEnded(s, today) ? null : nextPayment(s.startDate, f, today),
      };
    })
    .sort((a, b) => b.monthly - a.monthly || a.name.localeCompare(b.name)); // du plus cher au moins cher

  const running = all.filter((r) => runsIn(r, month));
  const others = all.filter((r) => !runsIn(r, month)); // terminés avant ce mois ou pas encore commencés
  const sum = (list: typeof all, k: "monthly" | "yearly") => list.reduce((t, r) => t + r[k], 0);
  const paid = running.flatMap((r) => r.paidThisMonth.map((d) => ({ d, cents: r.amountCents })));
  const toCome = paid.filter((p) => p.d >= today);
  const ranks = topRanks(running);
  const toCancel = isCurrent ? running.filter((r) => r.wantCancel && !r.endedAt) : [];
  const emails = Object.entries(Object.groupBy(running.filter((r) => r.email), (r) => r.email!.address)).sort(([a], [b]) => a.localeCompare(b)) as [string, typeof all][];
  const alerts = isCurrent
    ? accounts
        .flatMap((a) => a.cards.map((c) => ({ ...c, account: a, status: statusOf.get(c.id)! })))
        .filter((c) => c.status !== "ok")
        .map((c) => ({ ...c, activeSubs: running.filter((r) => r.cardId === c.id && !isEnded(r, today)).length }))
        .filter((c) => c.activeSubs > 0)
    : [];

  return (
    <>
      {/* Mois affiché */}
      <div className="card flex items-center justify-between p-2">
        <Link href={query(shiftMonth(month, -1))} scroll={false} aria-label="Mois précédent" className="btn btn-ghost px-3 py-1.5">‹</Link>
        <div className="text-center">
          <p className="font-semibold capitalize">{formatMonth(month)}</p>
          {!isCurrent && <Link href={query(thisMonth)} scroll={false} className="text-xs font-semibold text-primary">Revenir à ce mois-ci</Link>}
        </div>
        <Link href={query(shiftMonth(month, 1))} scroll={false} aria-label="Mois suivant" className="btn btn-ghost px-3 py-1.5">›</Link>
      </div>

      {knownKeys.length > 1 && <PaymentFilter accounts={allAccounts} selected={selected} href={(next) => query(month, next)} />}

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
                    avant le <strong className="text-ink">{r.next && formatDate(r.next)}</strong> · {formatEUR(r.amountCents)} ({FREQUENCIES[r.f].label.toLowerCase()})
                  </p>
                </div>
                <form action={markCancelled.bind(null, r.id)}>
                  <ConfirmButton
                    message={`As-tu bien résilié « ${r.name} » auprès du service ?\n\nL'abonnement se terminera aujourd'hui : il sortira des totaux et du bilan des comptes à partir du mois prochain, et restera dans l'historique des mois passés (date de fin modifiable dans sa fiche).`}
                    className="btn btn-ghost shrink-0 px-3 py-1.5 text-sm"
                  >
                    C&apos;est résilié
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Cartes à changer */}
      {alerts.map((c) => (
        <Link key={c.id} href="/config" className={`block rounded-2xl p-4 text-sm ${statusChip[c.status]}`}>
          <strong>{c.account.name} · {c.name}</strong> {c.status === "expired" ? "a expiré" : "expire"} fin{" "}
          {formatExpiry(c.expMonth, c.expYear)} : {c.activeSubs} abonnement(s) à basculer. <u>Changer de carte →</u>
        </Link>
      ))}

      {/* Totaux du mois */}
      <section className="grid grid-cols-2 gap-4">
        <div className="col-span-2 rounded-2xl bg-primary p-5 text-on-primary">
          <p className="text-sm font-medium opacity-80">Par mois (équivalent)</p>
          <p className="text-4xl font-bold tracking-tight">{formatEUR(sum(running, "monthly"))}</p>
          <p className="text-xs opacity-80">{running.length} abonnement(s) en cours</p>
        </div>
        <div className="card p-4">
          <p className="text-sm text-muted">Par an</p>
          <p className="text-2xl font-bold">{formatEUR(sum(running, "yearly"))}</p>
        </div>
        <div className="card p-4">
          <p className="text-sm text-muted">Prélevé ce mois</p>
          <p className="text-2xl font-bold">{formatEUR(paid.reduce((t, p) => t + p.cents, 0))}</p>
          <p className="text-xs text-muted">
            {paid.length} prélèvement(s){isCurrent && toCome.length > 0 && ` · ${formatEUR(toCome.reduce((t, p) => t + p.cents, 0))} à venir`}
          </p>
        </div>
      </section>

      {/* Bilan mensuel par compte : entrées − (abonnements + virements vers mes autres comptes) */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Par compte, chaque mois</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {accounts.map((a) => {
            const list = running.filter((r) => r.accountId === a.id);
            const recap = accountRecap(a.id, incomes, sum(list, "monthly"));
            return (
              <Link key={a.id} href={`/compte/${a.id}`} transitionTypes={["nav-forward"]} className="card block space-y-2 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{a.name}</p>
                  <p className="text-xs text-muted">{list.length} abo. · {formatEUR(sum(list, "yearly"))} /an</p>
                </div>
                <RecapLines recap={recap} />
                <p className="flex justify-between text-xs font-semibold text-primary">
                  <span>{recap.inCents === 0 ? "Aucune entrée renseignée" : ""}</span>
                  <span>Détail par catégorie ›</span>
                </p>
              </Link>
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
                  <p className="text-xs text-muted">{list.length} abonnement(s)</p>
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
          <h2 className="text-lg font-bold">Abonnements du mois</h2>
          {addButton}
        </div>
        {suggestions}
        {running.length === 0 && <p className="card p-6 text-center text-muted">Aucun abonnement en cours ce mois-là.</p>}
        <ul className="space-y-3">
          {running.map((r) => <Row key={r.id} r={r} rank={ranks.get(r.id)} isCurrent={isCurrent} status={r.cardId ? statusOf.get(r.cardId) : undefined} formProps={formProps} />)}
        </ul>
        {others.length > 0 && (
          <details className="space-y-3">
            <summary className="cursor-pointer text-sm font-semibold text-muted">Terminés ou pas encore commencés ({others.length})</summary>
            <ul className="mt-3 space-y-3 opacity-60">
              {others.map((r) => <Row key={r.id} r={r} isCurrent={isCurrent} monthStart={monthStart} formProps={formProps} />)}
            </ul>
          </details>
        )}
      </section>
    </>
  );
}

type RowData = Awaited<ReturnType<typeof prisma.subscription.findMany<{ include: { account: true; card: true; email: true; game: { select: { emoji: true } } } }>>>[number] & {
  f: keyof typeof FREQUENCIES;
  monthly: number;
  paidThisMonth: Date[];
  next: Date | null;
};

// Un abonnement de la liste ; le toucher ouvre sa fiche (modifier, changer le prix, supprimer).
function Row({ r, rank, isCurrent, status, monthStart, formProps }: {
  r: RowData;
  rank?: number;
  isCurrent: boolean;
  status?: ReturnType<typeof cardStatus>;
  monthStart?: Date;
  formProps: Omit<Parameters<typeof SubscriptionForm>[0], "action" | "values" | "submitLabel">;
}) {
  // Date affichée : prochain prélèvement (mois en cours), prélèvements du mois (autre mois), ou début / fin.
  const when = monthStart
    ? r.startDate >= monthStart ? `commence le ${formatDate(r.startDate)}` : `terminé le ${formatDate(r.endedAt!)}`
    : isCurrent
      ? r.next ? formatDate(r.next) : `fini le ${formatDate(r.endedAt!)}`
      : r.paidThisMonth.length ? r.paidThisMonth.map(formatDate).join(", ") : "pas de prélèvement";
  return (
    <li>
      <Sheet
        title={`Modifier « ${r.name} »`}
        triggerLabel={`Modifier ${r.name}`}
        triggerClassName={`card flex w-full items-center gap-3 p-3 text-left ${rank ? rankStyle[rank].card : ""}`}
        trigger={<>
          <span className={`grid size-10 shrink-0 place-items-center rounded-full font-bold ${rank ? rankStyle[rank].avatar : "bg-primary-soft text-primary"}`} aria-hidden>
            {r.game?.emoji ?? r.name[0]?.toUpperCase()}
          </span>
          <span className="block min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-semibold">{r.name}</span>
              {rank && <span className="chip shrink-0 bg-surface text-muted">Top {rank}</span>}
              {r.wantCancel && !r.endedAt && <span className="chip shrink-0 bg-warn-soft text-warn">à résilier</span>}
            </span>
            <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
              {paymentLabel(r)}
              {status && status !== "ok" && <span className={`chip ${statusChip[status]}`}>{status === "expired" ? "carte expirée" : "carte expire bientôt"}</span>}
              {r.paidVia && <span className="chip bg-primary-soft text-primary">via {r.paidVia}</span>}
              {r.store && <span className="chip bg-primary-soft text-primary">{r.store}</span>}
              {r.category && <span className="chip bg-bg text-muted">{r.category}</span>}
            </span>
            {r.email && <span className="block truncate text-xs text-muted">✉ {r.email.address}</span>}
          </span>
          <span className="block shrink-0 text-right">
            <span className="block font-bold tabular-nums">{formatEUR(r.amountCents)}</span>
            <span className="block text-xs text-muted">{FREQUENCIES[r.f].label}</span>
            {r.f !== "MONTHLY" && <span className="block text-xs font-semibold tabular-nums text-primary">≈ {formatEUR(r.monthly)} /mois</span>}
            <span className="block text-xs font-medium tabular-nums">{when}</span>
          </span>
        </>}
      >
        <SubscriptionForm action={updateSubscription.bind(null, r.id)} {...formProps} values={r} submitLabel="Enregistrer" />
        {r.next && (
          <details className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">Le prix change ?</summary>
            <form action={changePrice.bind(null, r.id)} className="mt-3 flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
                Nouveau prix (€)
                <input name="amount" required inputMode="decimal" placeholder="13,99" className="field" />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                À partir du
                <input type="date" name="from" required defaultValue={r.next.toISOString().slice(0, 10)} className="field" />
              </label>
              <button className="btn shrink-0">Appliquer</button>
              <p className="w-full text-xs text-muted">L&apos;ancien prix est gardé pour les mois passés.</p>
            </form>
          </details>
        )}
        <form action={deleteSubscription.bind(null, r.id)} className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <ConfirmButton message={`Supprimer définitivement « ${r.name} » et tout son historique ?`} className="btn btn-ghost text-danger">Supprimer</ConfirmButton>
          <span className="text-xs text-muted">Pour l&apos;arrêter en gardant l&apos;historique, mets une date de fin.</span>
        </form>
      </Sheet>
    </li>
  );
}

type FilterAccount = { id: number; name: string; cards: { id: number; name: string }[] };

// Filtre par compte, carte ou prélèvement SEPA : des liens qui modifient ?cartes=… (rien de coché = tout afficher).
function PaymentFilter({ accounts, selected, href }: { accounts: FilterAccount[]; selected: Set<number>; href: (cartes: string) => string }) {
  const toggle = (keys: number[]) => href(toggleCardFilter(selected, keys));
  const chip = (on: boolean) => `chip py-1 text-sm ${on ? "bg-primary text-on-primary" : "border border-line bg-surface text-muted"}`;
  return (
    <details open={selected.size > 0} className="card p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Filtrer par compte / carte{selected.size > 0 && <span className="text-primary"> · {selected.size} sélection(s)</span>}
      </summary>
      <div className="mt-3 space-y-2">
        {accounts.map((a) => {
          const keys = [...a.cards.map((c) => c.id), -a.id];
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-1.5">
              <Link href={toggle(keys)} scroll={false} className={chip(keys.every((k) => selected.has(k)))}>{a.name}</Link>
              {a.cards.map((c) => (
                <Link key={c.id} href={toggle([c.id])} scroll={false} className={chip(selected.has(c.id))}>💳 {c.name}</Link>
              ))}
              <Link href={toggle([-a.id])} scroll={false} className={chip(selected.has(-a.id))}>🏦 SEPA</Link>
            </div>
          );
        })}
        {selected.size > 0 && <Link href={href("")} scroll={false} className="inline-block text-sm font-semibold text-primary">Tout afficher</Link>}
      </div>
    </details>
  );
}

// Une seule <datalist> par liste pour tous les formulaires de la page (les champs la référencent par id).
function Suggestions(lists: { categories: string[]; paidVias: string[]; stores: string[] }) {
  const all = { ...lists, services: KNOWN_SERVICES.map((s) => s.name) };
  const ids = { categories: "categories", paidVias: "paid-vias", stores: "stores", services: "services" } as const;
  return (
    <>
      {(Object.keys(ids) as (keyof typeof ids)[]).map((k) => (
        <datalist key={k} id={ids[k]}>
          {all[k].map((v) => <option key={v} value={v} />)}
        </datalist>
      ))}
    </>
  );
}
