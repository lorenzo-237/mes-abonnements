import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { cardLabel, cardStatus, formatExpiry } from "@/lib/billing";
import Link from "next/link";
import {
  createAccount, createCard, createEmail, createIncome, deleteAccount, deleteCard, deleteEmail, deleteIncome, logout, moveCardSubscriptions,
  updateCard, updateEmail, updateIncome, updateSoonDays,
} from "@/app/actions";
import { formatEUR } from "@/lib/billing";
import { ConfirmButton } from "@/app/ConfirmButton";
import { Loading, PageTitle, statusChip, PageTransition } from "../ui";
import { Sheet } from "../Sheet";
import { IncomeForm } from "./IncomeForm";
import { CardForm } from "./CardForm";
import { CryptoSection } from "./CryptoSection";

const TABS = [
  { id: "comptes", label: "Comptes" },
  { id: "entrees", label: "Entrées" },
  { id: "crypto", label: "Crypto" },
  { id: "adresses", label: "Adresses" },
  { id: "general", label: "Général" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function ConfigPage({ searchParams }: PageProps<"/config">) {
  return (
    <PageTransition>
      <PageTitle>Réglages</PageTitle>
      <Suspense fallback={<Loading />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Settings({ searchParams }: Pick<PageProps<"/config">, "searchParams">) {
  const userId = await requireUser();
  const { onglet } = await searchParams;
  const tab: Tab = TABS.find((t) => t.id === onglet)?.id ?? "comptes";
  const [user, accounts, emails, incomes] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, soonDays: true } }),
    prisma.account.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      include: {
        cards: { orderBy: [{ expYear: "desc" }, { expMonth: "desc" }], include: { _count: { select: { subscriptions: true } } } },
        _count: { select: { subscriptions: true } },
      },
    }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, include: { _count: { select: { subscriptions: true, games: true } } } }),
    prisma.income.findMany({ where: { userId }, orderBy: [{ account: { name: "asc" } }, { amountCents: "desc" }], include: { account: true, fromAccount: true } }),
  ]);
  const emailCategories = [...new Set(emails.map((e) => e.category).filter((c): c is string => !!c))].sort();
  const emailGroups = Object.entries(Object.groupBy(emails, (e) => e.category ?? "")).sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const incomeCategories = [...new Set(incomes.map((i) => i.category).filter((c): c is string => !!c))].sort();
  const allCards = accounts.flatMap((a) =>
    a.cards.map((c) => ({ ...c, status: cardStatus(c.expMonth, c.expYear, new Date(), user.soonDays), label: cardLabel({ ...c, account: a }) })),
  );

  return (
    <>
    <nav aria-label="Sections des réglages" className="sticky top-0 z-10 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur">
      <ul className="grid grid-cols-5 gap-1 rounded-2xl border border-line bg-surface p-1">
        {TABS.map((t) => (
          <li key={t.id}>
            <Link
              href={t.id === "comptes" ? "/config" : `/config?onglet=${t.id}`}
              scroll={false}
              aria-current={tab === t.id ? "page" : undefined}
              className={`block rounded-xl py-2 text-center text-xs font-semibold sm:text-sm ${tab === t.id ? "bg-primary text-on-primary" : "text-muted"}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>

    {tab === "entrees" && (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Entrées d&apos;argent (par mois)</h2>
      {accounts.length === 0 ? (
        <p className="card p-4 text-sm text-muted">Crée d&apos;abord un compte dans l&apos;onglet Comptes.</p>
      ) : (
        <>
          <div className="card divide-y divide-line">
            {incomes.length === 0 && <p className="p-4 text-sm text-muted">Indique ce qui arrive sur chaque compte (salaire, virements…) pour voir ce qui reste après les abonnements.</p>}
            {incomes.map((i) => (
              <div key={i.id} className="flex items-center gap-3 p-3">
                <Sheet
                  title={`Modifier « ${i.label} »`}
                  triggerLabel={`Modifier ${i.label}`}
                  triggerClassName="block min-w-0 flex-1 text-left"
                  trigger={<>
                    <span className="block truncate font-medium">{i.label}{i.category && <span className="chip ml-2 bg-bg text-muted">{i.category}</span>}</span>
                    <span className="block text-xs text-muted">
                      → {i.account.name}{i.fromAccount ? ` · virement depuis ${i.fromAccount.name} (retiré de ${i.fromAccount.name})` : " · entrée extérieure"}
                    </span>
                  </>}
                >
                  <IncomeForm action={updateIncome.bind(null, i.id)} accounts={accounts} values={i} submitLabel="Enregistrer" />
                </Sheet>
                <span className="shrink-0 font-bold text-ok tabular-nums">+ {formatEUR(i.amountCents)}</span>
                <form action={deleteIncome.bind(null, i.id)}>
                  <ConfirmButton message={`Supprimer l'entrée « ${i.label} » ?`} className="text-sm font-medium text-danger">Suppr.</ConfirmButton>
                </form>
              </div>
            ))}
          </div>
          <div className="card space-y-3 p-4">
            <h3 className="font-semibold">Nouvelle entrée</h3>
            <IncomeForm action={createIncome} accounts={accounts} submitLabel="Ajouter" />
          </div>
          <datalist id="income-categories">
            {incomeCategories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </>
      )}
    </section>
    )}

    {tab === "crypto" && <CryptoSection userId={userId} emails={emails} />}

    {tab === "adresses" && (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Adresses mail</h2>
      {emails.length === 0 && <p className="card p-4 text-sm text-muted">Ajoute tes adresses (perso, pro, jeux…) pour les associer à tes abonnements, jeux et comptes crypto.</p>}
      {emailGroups.map(([category, list]) => (
        <div key={category} className="space-y-2">
          <h3 className="text-sm font-semibold text-muted">{category || "Sans catégorie"}</h3>
          <div className="card divide-y divide-line">
            {list!.map((e) => (
              <div key={e.id} className="flex items-center gap-3 p-3">
                <Sheet title="Modifier l'adresse" triggerLabel={`Modifier ${e.address}`} triggerClassName="block min-w-0 flex-1 text-left" trigger={<>
                  <span className="block truncate font-medium">{e.address}</span>
                  <span className="block text-xs text-muted">{e._count.subscriptions} abonnement(s) · {e._count.games} jeu(x)</span>
                </>}>
                  <EmailForm action={updateEmail.bind(null, e.id)} values={e} submitLabel="Enregistrer" />
                </Sheet>
                <form action={deleteEmail.bind(null, e.id)}>
                  <ConfirmButton message={`Supprimer l'adresse ${e.address} ? Les abonnements, jeux et comptes crypto liés la perdront.`} className="text-sm font-medium text-danger">Supprimer</ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="card space-y-3 p-4">
        <h3 className="font-semibold">Nouvelle adresse</h3>
        <EmailForm action={createEmail} submitLabel="Ajouter" />
      </div>
      <datalist id="email-categories">
        {["Jeux vidéo", "Perso", "Pro", "Freelance", ...emailCategories].filter((c, k, all) => all.indexOf(c) === k).map((c) => <option key={c} value={c} />)}
      </datalist>
    </section>
    )}

    {tab === "comptes" && (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Comptes et cartes</h2>
      {accounts.map((a) => (
        <div key={a.id} className="card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="font-bold">{a.name}</p>
            {a.cards.length === 0 && a._count.subscriptions === 0 && (
              <form action={deleteAccount.bind(null, a.id)}>
                <ConfirmButton message={`Supprimer le compte ${a.name} et ses entrées d'argent ?`} className="text-sm font-medium text-danger">Supprimer</ConfirmButton>
              </form>
            )}
          </div>

          <ul className="space-y-2">
            {allCards.filter((c) => c.accountId === a.id).map((c) => {
              const others = allCards.filter((o) => o.id !== c.id);
              return (
                <li key={c.id} className="space-y-2 rounded-xl bg-bg p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Sheet title={`Modifier « ${c.name} »`} triggerLabel={`Modifier la carte ${c.name}`} triggerClassName="font-semibold underline decoration-line underline-offset-4"
                      trigger={<>💳 {c.name}{c.last4 && <span className="font-mono font-normal text-muted"> •••• {c.last4}</span>}</>}>
                      <CardForm action={updateCard.bind(null, c.id)} values={c} submitLabel="Enregistrer" />
                    </Sheet>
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

          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">+ Ajouter une carte</summary>
            <div className="mt-3"><CardForm action={createCard.bind(null, a.id)} submitLabel="Ajouter" /></div>
          </details>
          <p className="text-xs text-muted">🏦 Un abonnement peut aussi être prélevé directement sur le compte (SEPA), sans carte.</p>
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
    )}

    {tab === "general" && (
    <>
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
    )}
    </>
  );
}

function EmailForm({ action, values, submitLabel }: {
  action: (formData: FormData) => Promise<void>;
  values?: { address: string; category: string | null };
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
      <label className="grid gap-1 text-sm font-medium">
        Adresse
        <input type="email" name="address" required placeholder="nouvelle@adresse.fr" defaultValue={values?.address} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Catégorie
        <input name="category" list="email-categories" placeholder="Jeux vidéo, Pro…" defaultValue={values?.category ?? ""} className="field" />
      </label>
      <button className="btn">{submitLabel}</button>
    </form>
  );
}
