// Catégories proposées pour une saisie en un geste ; « Autre » reste libre.
export const EXPENSE_CATEGORIES = [
  { label: "Courses", emoji: "🛒" },
  { label: "Restaurants", emoji: "🍽️" },
  { label: "Maison", emoji: "🏠" },
  { label: "Transport", emoji: "🚗" },
  { label: "Loisirs", emoji: "🎉" },
  { label: "Shopping", emoji: "🛍️" },
  { label: "Santé", emoji: "💊" },
  { label: "Cadeaux", emoji: "🎁" },
  { label: "Animaux", emoji: "🐾" },
  { label: "Divers", emoji: "📦" },
] as const;

export const categoryEmoji = (category: string) => EXPENSE_CATEGORIES.find((c) => c.label === category)?.emoji ?? "🏷️";

type Values = { amountCents: number; category: string; date: Date; label: string | null; notes: string | null; offBudget: boolean; fromSavings: boolean };

export function ExpenseForm({
  action,
  accountId,
  defaultDate,
  values,
  submitLabel,
  idPrefix,
}: {
  action: (formData: FormData) => Promise<void>;
  accountId: number;
  defaultDate: string;
  values?: Values;
  submitLabel: string;
  idPrefix: string; // les radios de chaque formulaire de la page doivent avoir des id distincts
}) {
  const preset = EXPENSE_CATEGORIES.some((c) => c.label === values?.category);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="accountId" value={accountId} />
      <div className="flex gap-2">
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
          Montant (€)
          <input name="amount" required inputMode="decimal" placeholder="0,00" defaultValue={values ? (values.amountCents / 100).toFixed(2).replace(".", ",") : ""} className="field text-2xl font-bold" />
        </label>
        <label className="grid w-40 gap-1 text-sm font-medium">
          Date
          <input type="date" name="date" required defaultValue={values ? values.date.toISOString().slice(0, 10) : defaultDate} className="field" />
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Catégorie</legend>
        <div className="flex flex-wrap gap-1.5">
          {EXPENSE_CATEGORIES.map((c) => (
            <label key={c.label} htmlFor={`${idPrefix}-${c.label}`} className="cursor-pointer">
              <input type="radio" id={`${idPrefix}-${c.label}`} name="category" value={c.label} defaultChecked={values?.category === c.label} className="peer sr-only" />
              <span className="chip border border-line bg-surface py-1.5 text-sm text-ink peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-primary">
                {c.emoji} {c.label}
              </span>
            </label>
          ))}
        </div>
        <input name="categoryOther" list="expense-categories" placeholder="… ou une autre catégorie" defaultValue={values && !preset ? values.category : ""} aria-label="Autre catégorie" className="field" />
      </fieldset>

      <label className="grid gap-1 text-sm font-medium">
        <span>Libellé <span className="font-normal text-muted">(facultatif)</span></span>
        <input name="label" placeholder="Carrefour, ciné…" defaultValue={values?.label ?? ""} className="field" />
      </label>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="offBudget" defaultChecked={values?.offBudget} className="size-5 accent-primary" /> Hors budget
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="fromSavings" defaultChecked={values?.fromSavings} className="size-5 accent-primary" /> Pris sur l&apos;épargne <span className="font-normal text-muted">(compté 0)</span>
        </label>
      </div>

      <details open={!!values?.notes}>
        <summary className="cursor-pointer text-sm font-medium text-muted">Notes</summary>
        <textarea name="notes" rows={2} defaultValue={values?.notes ?? ""} className="field mt-2" />
      </details>

      <button className="btn w-full">{submitLabel}</button>
    </form>
  );
}
