import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/billing";
import { createCryptoAccount, createHolding, deleteCryptoAccount, deleteHolding, updateCryptoAccount, updateHolding } from "@/app/actions";
import { ConfirmButton } from "@/app/ConfirmButton";
import { Sheet } from "../Sheet";

const usdt = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatUSDT = (cents: number) => `${usdt.format(cents / 100)} USDT`;

type Email = { id: number; address: string };

// Comptes crypto (fournisseur, portefeuille, adresse mail) et leurs avoirs, avec la dernière valeur relevée en USDT.
export async function CryptoSection({ userId, emails }: { userId: number; emails: Email[] }) {
  const accounts = await prisma.cryptoAccount.findMany({
    where: { userId },
    orderBy: { provider: "asc" },
    include: { email: true, holdings: { orderBy: { symbol: "asc" } } },
  });
  const valued = (h: { valueUsdtCents: number | null }) => h.valueUsdtCents ?? 0;
  const total = accounts.flatMap((a) => a.holdings).reduce((t, h) => t + valued(h), 0);

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">Crypto</h2>
        {total > 0 && <p className="text-sm text-muted">Total : <strong className="text-ink">{formatUSDT(total)}</strong></p>}
      </div>

      {accounts.map((a) => (
        <div key={a.id} className="card space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <Sheet title={`Modifier ${a.provider}`} triggerLabel={`Modifier ${a.provider}`} triggerClassName="min-w-0 text-left" trigger={<>
              <span className="block font-bold">{a.provider} <span className="chip bg-bg font-medium text-muted">{a.wallet}</span></span>
              {a.email && <span className="block truncate text-xs text-muted">✉ {a.email.address}</span>}
              {a.notes && <span className="block text-xs text-muted">{a.notes}</span>}
            </>}>
              <CryptoAccountForm action={updateCryptoAccount.bind(null, a.id)} emails={emails} values={a} submitLabel="Enregistrer" />
              <form action={deleteCryptoAccount.bind(null, a.id)} className="border-t border-line pt-4">
                <ConfirmButton message={`Supprimer ${a.provider} (${a.wallet}) et toutes ses lignes ?`} className="btn btn-ghost text-danger">Supprimer ce compte crypto</ConfirmButton>
              </form>
            </Sheet>
            <p className="shrink-0 font-bold tabular-nums">{formatUSDT(a.holdings.reduce((t, h) => t + valued(h), 0))}</p>
          </div>

          <ul className="divide-y divide-line rounded-xl bg-bg">
            {a.holdings.map((h) => (
              <li key={h.id}>
                <Sheet title={`${h.symbol} chez ${a.provider}`} triggerLabel={`Modifier ${h.symbol}`} triggerClassName="flex w-full items-center gap-3 p-3 text-left text-sm" trigger={<>
                  <span className="w-16 shrink-0 font-mono font-bold">{h.symbol}</span>
                  <span className="min-w-0 flex-1 truncate font-mono tabular-nums">{h.quantity}</span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{h.valueUsdtCents != null ? formatUSDT(h.valueUsdtCents) : "—"}</span>
                    <span className="block text-xs text-muted">relevé le {formatDate(h.updatedAt)}</span>
                  </span>
                </>}>
                  <HoldingForm action={updateHolding.bind(null, h.id)} values={h} submitLabel="Enregistrer" />
                  <form action={deleteHolding.bind(null, h.id)} className="border-t border-line pt-4">
                    <ConfirmButton message={`Supprimer la ligne ${h.symbol} ?`} className="btn btn-ghost text-danger">Supprimer</ConfirmButton>
                  </form>
                </Sheet>
              </li>
            ))}
          </ul>
          <HoldingForm action={createHolding.bind(null, a.id)} submitLabel="+ Ligne" compact />
        </div>
      ))}

      <div className="card space-y-3 p-4">
        <h3 className="font-semibold">Nouveau compte crypto</h3>
        <CryptoAccountForm action={createCryptoAccount} emails={emails} submitLabel="Ajouter" />
      </div>
    </section>
  );
}

function CryptoAccountForm({
  action,
  emails,
  values,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  emails: Email[];
  values?: { provider: string; wallet: string; emailId: number | null; notes: string | null };
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-medium">
        Fournisseur
        <input name="provider" required placeholder="Binance, Kraken…" defaultValue={values?.provider} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Portefeuille
        <input name="wallet" placeholder="Spot" defaultValue={values?.wallet ?? "Spot"} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Adresse mail du compte
        <select name="emailId" defaultValue={values?.emailId ?? ""} className="field">
          <option value="">— Aucune —</option>
          {emails.map((e) => <option key={e.id} value={e.id}>{e.address}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Notes
        <input name="notes" defaultValue={values?.notes ?? ""} className="field" />
      </label>
      <button className="btn w-full sm:col-span-2 sm:ml-auto sm:w-auto">{submitLabel}</button>
    </form>
  );
}

function HoldingForm({
  action,
  values,
  submitLabel,
  compact,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: { symbol: string; quantity: string; valueUsdtCents: number | null };
  submitLabel: string;
  compact?: boolean;
}) {
  return (
    <form action={action} className={compact ? "flex items-end gap-2" : "grid gap-3"}>
      <label className={`grid gap-1 text-sm font-medium ${compact ? "w-20 shrink-0" : ""}`}>
        Crypto
        <input name="symbol" required placeholder="BTC" defaultValue={values?.symbol} autoCapitalize="characters" className="field uppercase" />
      </label>
      <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
        Quantité
        <input name="quantity" required inputMode="decimal" placeholder="0,0045" defaultValue={values?.quantity.replace(".", ",")} className="field" />
      </label>
      <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
        Valeur USDT
        <input name="value" inputMode="decimal" placeholder="129" defaultValue={values?.valueUsdtCents != null ? (values.valueUsdtCents / 100).toFixed(2).replace(".", ",") : ""} className="field" />
      </label>
      <button className={compact ? "btn shrink-0 px-3" : "btn w-full sm:ml-auto sm:w-auto"}>{submitLabel}</button>
    </form>
  );
}
