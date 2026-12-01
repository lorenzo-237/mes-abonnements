import { FREQUENCIES, parseTags } from "@/lib/billing";
import { TagInput } from "./TagInput";

type CardOption = { id: number; label: string };
type Values = {
  name: string;
  amountCents: number;
  frequency: string;
  startDate: Date;
  cardId: number;
  tags: string | null;
  emailId: number | null;
  active: boolean;
  wantCancel: boolean;
  category: string | null;
  notes: string | null;
};

export const input = "field";
export const button = "btn";

export function SubscriptionForm({
  action,
  cards,
  tags,
  emails,
  values,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  cards: CardOption[];
  tags: string[];
  emails: { id: number; address: string }[];
  values?: Values;
  submitLabel: string;
}) {
  const v = values;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-medium">
        Nom
        <input name="name" required defaultValue={v?.name} placeholder="Netflix, OVH monsite.fr…" className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Montant (€)
        <input name="amount" required inputMode="decimal" defaultValue={v ? (v.amountCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="12,99" className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Fréquence
        <select name="frequency" defaultValue={v?.frequency ?? "MONTHLY"} className={input}>
          {Object.entries(FREQUENCIES).map(([key, f]) => (
            <option key={key} value={key}>{f.label}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Date d&apos;un prélèvement
        <input type="date" name="startDate" required defaultValue={v?.startDate.toISOString().slice(0, 10)} className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Carte débitée
        <select name="cardId" required defaultValue={v?.cardId} className={input}>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Adresse mail du compte
        <select name="emailId" defaultValue={v?.emailId ?? ""} className={input}>
          <option value="">— Aucune —</option>
          {emails.map((e) => <option key={e.id} value={e.id}>{e.address}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Catégorie
        <input name="category" list="categories" defaultValue={v?.category ?? ""} placeholder="Streaming, Domaine, Hébergement…" className={input} />
      </label>
      <div className="grid gap-1 text-sm font-medium sm:col-span-2">
        <span>Tags <span className="font-normal text-muted">(PayPal, Lydia… libre)</span></span>
        <TagInput name="tags" defaultValue={parseTags(v?.tags ?? null)} suggestions={tags} />
      </div>
      <label className="grid gap-1 text-sm font-medium sm:col-span-2">
        Notes
        <input name="notes" defaultValue={v?.notes ?? ""} className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-5 font-medium sm:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-5 accent-primary" name="active" defaultChecked={v?.active ?? true} /> Actif
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-5 accent-primary" name="wantCancel" defaultChecked={v?.wantCancel} /> Souhaite résilier
        </label>
        <button className={`${button} w-full sm:ml-auto sm:w-auto`}>{submitLabel}</button>
      </div>
    </form>
  );
}
