type Account = { id: number; name: string };
type Values = { label: string; category: string | null; amountCents: number; accountId: number; fromAccountId: number | null };

// Entrée d'argent mensuelle sur un compte : extérieure (salaire, remboursement) ou virement depuis un autre de mes comptes.
export function IncomeForm({
  action,
  accounts,
  values,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  accounts: Account[];
  values?: Values;
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-medium">
        Compte qui reçoit
        <select name="accountId" required defaultValue={values?.accountId} className="field">
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Montant par mois (€)
        <input name="amount" required inputMode="decimal" placeholder="2000" defaultValue={values ? (values.amountCents / 100).toFixed(2).replace(".", ",") : ""} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Source
        <input name="label" required placeholder="Salaire, Virement de Paul…" defaultValue={values?.label} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Catégorie <span className="font-normal text-muted">(libre)</span>
        <input name="category" list="income-categories" placeholder="Loyer, Revenus…" defaultValue={values?.category ?? ""} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium sm:col-span-2">
        Type
        <select name="fromAccountId" defaultValue={values?.fromAccountId ?? ""} className="field">
          <option value="">Entrée extérieure (salaire, remboursement…) : ne retire rien ailleurs</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>Virement depuis mon compte {a.name} : retiré de {a.name}</option>)}
        </select>
      </label>
      <button className="btn w-full sm:col-span-2 sm:ml-auto sm:w-auto">{submitLabel}</button>
    </form>
  );
}
