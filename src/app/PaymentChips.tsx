import type { PaymentOption } from "./(app)/formOptions";

// Choix du moyen de paiement en un geste : par compte, ses cartes et le prélèvement SEPA (champ `payment`).
// Les cartes expirées ne sont proposées que si c'est le choix actuel.
export function PaymentChips({ options, defaultValue }: { options: PaymentOption[]; defaultValue?: string }) {
  const shown = options.filter((o) => !o.expired || o.value === defaultValue);
  const groups = Object.entries(Object.groupBy(shown, (o) => o.account));
  const first = defaultValue ?? shown.find((o) => !o.expired)?.value;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Payé avec</legend>
      {groups.map(([account, list]) => (
        <div key={account} className="flex flex-wrap items-center gap-1.5">
          <span className="w-full text-xs font-semibold text-muted">{account}</span>
          {list!.map((o) => (
            <label key={o.value} className="cursor-pointer">
              <input type="radio" name="payment" value={o.value} required defaultChecked={o.value === first} className="peer sr-only" />
              <span className="chip border border-line bg-surface py-1.5 text-sm text-ink peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-primary">
                {o.value.startsWith("account:") ? "🏦" : "💳"} {o.label}{o.expired && " (expirée)"}
              </span>
            </label>
          ))}
        </div>
      ))}
    </fieldset>
  );
}
