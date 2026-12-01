import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import {
  budgetSummary, countedCents, formatDate, formatEUR, formatMonth, groupSum, isMonth, monthOf, monthRange, shiftMonth, todayUTC,
} from "@/lib/billing";
import { createExpense, deleteExpense, setBudget, updateExpense } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";
import { Loading, PageTitle, PageTransition } from "../ui";
import { Sheet } from "../Sheet";
import { ExpenseForm, categoryEmoji } from "./ExpenseForm";

export default function BudgetPage({ searchParams }: PageProps<"/budget">) {
  return (
    <PageTransition>
      <PageTitle>Budget du mois</PageTitle>
      <Suspense fallback={<Loading />}>
        <Budget searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Budget({ searchParams }: Pick<PageProps<"/budget">, "searchParams">) {
  const userId = await requireUser();
  const [{ compte, mois }, accounts] = await Promise.all([
    searchParams,
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (accounts.length === 0) {
    return (
      <p className="card p-8 text-center text-muted">
        Crée d&apos;abord un compte dans les <Link href="/config" className="font-semibold text-primary">Réglages</Link>.
      </p>
    );
  }

  const today = todayUTC();
  const account = accounts.find((a) => String(a.id) === compte) ?? accounts[0];
  const month = isMonth(mois) ? mois : monthOf(today);
  const href = (accountId: number, m: string) => `/budget?compte=${accountId}&mois=${m}`;

  const [budget, previous, expenses, usedCategories] = await Promise.all([
    prisma.budget.findUnique({ where: { accountId_month: { accountId: account.id, month } } }),
    prisma.budget.findFirst({ where: { accountId: account.id, month: { lt: month } }, orderBy: { month: "desc" } }),
    prisma.expense.findMany({ where: { userId, accountId: account.id, date: monthRange(month) }, orderBy: [{ date: "desc" }, { id: "desc" }] }),
    prisma.expense.findMany({ where: { userId }, distinct: ["category"], select: { category: true } }),
  ]);
  const summary = budgetSummary(budget?.amountCents ?? 0, expenses);
  const positive = summary.restCents >= 0;
  const used = summary.allocatedCents > 0 ? Math.min(100, (summary.spentCents / summary.allocatedCents) * 100) : 0;
  // Saisie : date du jour si on regarde le mois en cours, sinon le 1er du mois affiché.
  const defaultDate = monthOf(today) === month ? today.toISOString().slice(0, 10) : `${month}-01`;
  const byDay = Object.entries(Object.groupBy(expenses, (e) => e.date.toISOString().slice(0, 10)));
  const byCategory = groupSum(expenses.filter((e) => !e.fromSavings), (e) => e.category, countedCents, "Divers");

  const budgetForm = (
    <form action={setBudget} className="flex items-end gap-2">
      <input type="hidden" name="accountId" value={account.id} />
      <input type="hidden" name="month" value={month} />
      <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
        Je m&apos;alloue pour {formatMonth(month)} (€)
        <input name="amount" required inputMode="decimal" placeholder="500" defaultValue={((budget ?? previous)?.amountCents ?? 0) / 100 || ""} className="field" />
      </label>
      <button className="btn shrink-0">Valider</button>
    </form>
  );

  return (
    <>
      {/* Compte et mois */}
      <div className="space-y-2">
        {accounts.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {accounts.map((a) => (
              <Link key={a.id} href={href(a.id, month)} scroll={false}
                className={`chip py-1 text-sm ${a.id === account.id ? "bg-primary text-on-primary" : "border border-line bg-surface text-muted"}`}>
                {a.name}
              </Link>
            ))}
          </div>
        )}
        <div className="card flex items-center justify-between p-2">
          <Link href={href(account.id, shiftMonth(month, -1))} scroll={false} aria-label="Mois précédent" className="btn btn-ghost px-3 py-1.5">‹</Link>
          <p className="font-semibold capitalize">{formatMonth(month)}</p>
          <Link href={href(account.id, shiftMonth(month, 1))} scroll={false} aria-label="Mois suivant" className="btn btn-ghost px-3 py-1.5">›</Link>
        </div>
      </div>

      {/* Ce qui reste */}
      {budget ? (
        <section className="card space-y-3 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">{account.name}</p>
            <Sheet title="Modifier le budget" triggerClassName="text-sm font-semibold text-primary" trigger="Modifier">
              {budgetForm}
            </Sheet>
          </div>
          <p className={`text-4xl font-bold tabular-nums ${positive ? "text-ok" : "text-danger"}`}>
            {formatEUR(summary.restCents)}<span className="text-sm font-normal text-muted"> {positive ? "restant" : "de dépassement"}</span>
          </p>
          <div className="h-2.5 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100} aria-label="Part du budget dépensée">
            <div className={`h-full rounded-full ${positive ? "bg-primary" : "bg-danger"}`} style={{ width: `${used}%` }} />
          </div>
          <dl className="space-y-0.5 text-sm tabular-nums">
            <div className="flex justify-between"><dt className="text-muted">Alloué</dt><dd>{formatEUR(summary.allocatedCents)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Dépensé</dt><dd>− {formatEUR(summary.spentCents)}</dd></div>
            {summary.offBudgetCents > 0 && (
              <div className="flex justify-between text-warn"><dt>dont hors budget</dt><dd>{formatEUR(summary.offBudgetCents)}</dd></div>
            )}
            {summary.savingsCents > 0 && (
              <div className="flex justify-between text-muted"><dt>Pris sur l&apos;épargne (non compté)</dt><dd>{formatEUR(summary.savingsCents)}</dd></div>
            )}
          </dl>
        </section>
      ) : (
        <section className="card space-y-2 p-4">
          <p className="text-sm text-muted">Combien veux-tu t&apos;allouer ce mois-ci sur {account.name} pour tes dépenses du quotidien ?</p>
          {budgetForm}
        </section>
      )}

      {/* Saisie rapide */}
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">Nouvelle dépense</h2>
        <ExpenseForm action={createExpense} accountId={account.id} defaultDate={defaultDate} submitLabel="Ajouter la dépense" idPrefix="new" />
      </section>

      {/* Par catégorie */}
      {byCategory.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Par catégorie</h2>
          <ul className="card divide-y divide-line">
            {byCategory.map((g) => (
              <li key={g.label} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span>{categoryEmoji(g.label)} {g.label} <span className="text-xs text-muted">· {g.count}</span></span>
                <span className="font-semibold tabular-nums">{formatEUR(g.cents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Dépenses du mois */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Dépenses ({expenses.length})</h2>
        {expenses.length === 0 && <p className="card p-6 text-center text-sm text-muted">Aucune dépense ce mois-ci.</p>}
        {byDay.map(([day, list]) => (
          <div key={day} className="space-y-1.5">
            <h3 className="text-xs font-semibold text-muted uppercase">{formatDate(new Date(day + "T00:00:00Z"))}</h3>
            <ul className="card divide-y divide-line">
              {list!.map((e) => (
                <li key={e.id}>
                  <Sheet title="Modifier la dépense" triggerLabel={`Modifier ${e.label ?? e.category}`} triggerClassName="flex w-full items-center gap-3 p-3 text-left" trigger={<>
                    <span className="text-xl" aria-hidden>{categoryEmoji(e.category)}</span>
                    <span className="block min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.label ?? e.category}</span>
                      <span className="flex flex-wrap gap-1 text-xs text-muted">
                        {e.label && <span>{e.category}</span>}
                        {e.offBudget && <span className="chip bg-warn-soft text-warn">hors budget</span>}
                        {e.fromSavings && <span className="chip bg-ok-soft text-ok">épargne</span>}
                      </span>
                      {e.notes && <span className="block truncate text-xs text-muted">{e.notes}</span>}
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${e.fromSavings ? "text-muted line-through" : ""}`}>{formatEUR(e.amountCents)}</span>
                  </>}>
                    <ExpenseForm action={updateExpense.bind(null, e.id)} accountId={account.id} defaultDate={defaultDate} values={e} submitLabel="Enregistrer" idPrefix={`e${e.id}`} />
                    <form action={deleteExpense.bind(null, e.id)} className="border-t border-line pt-4">
                      <ConfirmButton message="Supprimer cette dépense ?" className="btn btn-ghost text-danger">Supprimer</ConfirmButton>
                    </form>
                  </Sheet>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <datalist id="expense-categories">
        {usedCategories.map((c) => <option key={c.category} value={c.category} />)}
      </datalist>
    </>
  );
}
