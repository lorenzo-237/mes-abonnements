// Saisie d'une carte : un nom (unique dans le compte), l'expiration MM/AAAA pour les alertes,
// et les 4 derniers chiffres seulement si on le souhaite.
export function CardForm({ action, values, submitLabel }: {
  action: (formData: FormData) => Promise<void>;
  values?: { name: string; last4: string | null; expMonth: number; expYear: number };
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
      <label className="col-span-2 grid gap-1 text-sm font-medium sm:col-span-1">
        Nom
        <input name="name" required maxLength={40} placeholder="Carte perso, Visa pro…" defaultValue={values?.name} className="field" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Expiration
        <input
          name="expiry" required placeholder="MM/AAAA" maxLength={7} pattern="(0[1-9]|1[0-2])/[0-9]{4}" title="Format MM/AAAA, ex. 03/2027" autoComplete="cc-exp"
          defaultValue={values ? `${String(values.expMonth).padStart(2, "0")}/${values.expYear}` : undefined} className="field"
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        <span>4 chiffres <span className="font-normal text-muted">(option)</span></span>
        <input name="last4" pattern="\d{4}" maxLength={4} inputMode="numeric" placeholder="1234" defaultValue={values?.last4 ?? ""} className="field" />
      </label>
      <button className="btn col-span-2 sm:col-span-1">{submitLabel}</button>
    </form>
  );
}
