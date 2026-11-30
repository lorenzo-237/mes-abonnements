const EMOJIS = ["🎮", "⚔️", "🏎️", "⚽", "🧙", "🔫", "🧱", "🐉", "🏰", "🚀", "🃏", "🧟", "🐾", "🌍"];

type Values = { name: string; emoji: string; notes: string | null; emailId: number | null };

export function GameForm({
  action,
  emails,
  values,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  emails: { id: number; address: string }[];
  values?: Values;
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid gap-3">
      <div className="flex gap-2">
        <label className="grid w-20 gap-1 text-sm font-medium">
          Emoji
          <input name="emoji" list="game-emojis" defaultValue={values?.emoji ?? "🎮"} maxLength={16} className="field text-center text-xl" />
          <datalist id="game-emojis">
            {EMOJIS.map((e) => <option key={e} value={e} />)}
          </datalist>
        </label>
        <label className="grid flex-1 gap-1 text-sm font-medium">
          Nom du jeu
          <input name="name" required defaultValue={values?.name} placeholder="Elden Ring, FIFA…" className="field" />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium">
        Adresse mail du compte
        <select name="emailId" defaultValue={values?.emailId ?? ""} className="field">
          <option value="">— Aucune —</option>
          {emails.map((e) => <option key={e.id} value={e.id}>{e.address}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Notes
        <textarea name="notes" rows={3} defaultValue={values?.notes ?? ""} placeholder="Pseudo, plateforme, codes de secours…" className="field" />
      </label>
      <button className="btn w-full sm:ml-auto sm:w-auto">{submitLabel}</button>
    </form>
  );
}
