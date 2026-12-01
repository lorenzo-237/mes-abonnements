// Saisie d'une carte : 4 derniers chiffres et expiration MM/AAAA (ajout et modification).
export function CardForm({ action, values, submitLabel }: {
  action: (formData: FormData) => Promise<void>;
  values?: { last4: string; expMonth: number; expYear: number };
  submitLabel: string;
}) {
  return (
    <form action={action} className="flex items-end gap-2">
      <label className="grid w-24 gap-1 text-sm font-medium">
        4 derniers
        <input name="last4" required pattern="\d{4}" maxLength={4} inputMode="numeric" placeholder="1234" defaultValue={values?.last4} className="field" />
      </label>
      <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
        Expiration
        <input
          name="expiry" required placeholder="MM/AAAA" maxLength={7} pattern="(0[1-9]|1[0-2])/[0-9]{4}" title="Format MM/AAAA, ex. 03/2027" autoComplete="cc-exp"
          defaultValue={values ? `${String(values.expMonth).padStart(2, "0")}/${values.expYear}` : undefined} className="field"
        />
      </label>
      <button className="btn shrink-0 px-3">{submitLabel}</button>
    </form>
  );
}
