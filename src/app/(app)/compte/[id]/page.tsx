import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { FREQUENCIES, accountRecap, formatEUR, groupSum, isFrequency, monthlyCents, notEndedOn, todayUTC } from "@/lib/billing";
import { Loading, RecapLines, PageTransition } from "../../ui";

export default function AccountPage({ params }: PageProps<"/compte/[id]">) {
  return (
    <PageTransition>
      <Link href="/" transitionTypes={["nav-back"]} className="text-sm font-medium text-primary">← Retour</Link>
      <Suspense fallback={<Loading />}>
        <Detail params={params} />
      </Suspense>
    </PageTransition>
  );
}

async function Detail({ params }: Pick<PageProps<"/compte/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const userId = await requireUser();
  const [account, subs, incomes] = await Promise.all([
    prisma.account.findFirst({ where: { id, userId } }),
    prisma.subscription.findMany({ where: { userId, accountId: id, ...notEndedOn(todayUTC()) }, include: { card: true, game: { select: { emoji: true } } } }),
    prisma.income.findMany({ where: { userId }, include: { account: true, fromAccount: true } }),
  ]);
  if (!account) notFound();

  const rows = subs
    .filter((s) => isFrequency(s.frequency))
    .map((s) => ({ ...s, f: s.frequency as keyof typeof FREQUENCIES, monthly: monthlyCents(s.amountCents, s.frequency as keyof typeof FREQUENCIES) }))
    .sort((a, b) => b.monthly - a.monthly);
  const total = rows.reduce((t, r) => t + r.monthly, 0);
  const recap = accountRecap(id, incomes, total);
  const flows = incomes.filter((i) => i.accountId === id || i.fromAccountId === id);
  const monthly = (r: (typeof rows)[number]) => r.monthly;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{account.name}</h1>

      <section className="card space-y-2 p-4">
        <RecapLines recap={recap} />
      </section>

      {rows.length > 0 && (
        <>
          <Breakdown title="Par catégorie" groups={groupSum(rows, (r) => r.category, monthly, "Sans catégorie")} total={total} />
          <Breakdown title="Par moyen de paiement" groups={groupSum(rows, (r) => r.paidVia, monthly, "Direct (carte)")} total={total} />
          <Breakdown title="Par plateforme" groups={groupSum(rows, (r) => r.store, monthly, "Aucune plateforme")} total={total} />
        </>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Abonnements actifs ({rows.length})</h2>
        <ul className="card divide-y divide-line">
          {rows.length === 0 && <li className="p-4 text-sm text-muted">Aucun abonnement actif sur ce compte.</li>}
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.game?.emoji} {r.name}</p>
                <p className="truncate text-xs text-muted">
                  {r.card ? `💳 ${r.card.name}` : "🏦 Prélèvement SEPA"}{r.category && ` · ${r.category}`}{r.paidVia && ` · via ${r.paidVia}`}{r.store && ` · ${r.store}`}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="font-semibold">{formatEUR(r.monthly)} <span className="text-xs font-normal text-muted">/mois</span></p>
                {r.f !== "MONTHLY" && <p className="text-xs text-muted">{formatEUR(r.amountCents)} {FREQUENCIES[r.f].label.toLowerCase()}</p>}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">Pour modifier un abonnement, touche-le dans la liste de l&apos;accueil.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Entrées et virements</h2>
        <ul className="card divide-y divide-line">
          {flows.length === 0 && (
            <li className="p-4 text-sm text-muted">
              Rien de renseigné. <Link href="/config?onglet=entrees" className="font-semibold text-primary">Ajouter une entrée</Link>
            </li>
          )}
          {flows.map((i) => {
            const incoming = i.accountId === id;
            return (
              <li key={i.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.label}{i.category && <span className="chip ml-2 bg-bg text-muted">{i.category}</span>}</p>
                  <p className="text-xs text-muted">
                    {incoming ? (i.fromAccount ? `virement depuis ${i.fromAccount.name}` : "entrée extérieure") : `virement vers ${i.account.name}`}
                  </p>
                </div>
                <p className={`shrink-0 font-semibold tabular-nums ${incoming ? "text-ok" : ""}`}>{incoming ? "+" : "−"} {formatEUR(i.amountCents)}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function Breakdown({ title, groups, total }: { title: string; groups: { label: string; cents: number; count: number }[]; total: number }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="card space-y-3 p-4">
        {groups.map((g) => (
          <li key={g.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium">{g.label} <span className="text-xs font-normal text-muted">· {g.count}</span></span>
              <span className="shrink-0 font-semibold tabular-nums">{formatEUR(g.cents)} <span className="text-xs font-normal text-muted">/mois</span></span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (g.cents / total) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
