"use client";

import { useState } from "react";

// Date facultative : le calendrier natif ne permet pas toujours de la vider, d'où le bouton « Effacer ».
export function ClearableDate({ name, defaultValue, label }: { name: string; defaultValue?: string; label: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  return (
    <div className="flex gap-2">
      <input type="date" name={name} value={value} onChange={(e) => setValue(e.target.value)} aria-label={label} className="field min-w-0 flex-1" />
      {value && (
        <button type="button" onClick={() => setValue("")} aria-label={`Effacer : ${label}`} className="btn btn-ghost shrink-0 px-3">
          Effacer
        </button>
      )}
    </div>
  );
}
