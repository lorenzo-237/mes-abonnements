"use client";

import { useState } from "react";
import { parseTags } from "@/lib/billing";

// Envoie les tags dans un champ caché `name` ("PayPal,Lydia") ; le serveur re-nettoie avec parseTags.
export function TagInput({ name, defaultValue, suggestions }: { name: string; defaultValue: string[]; suggestions: string[] }) {
  const [tags, setTags] = useState(defaultValue);
  const [draft, setDraft] = useState("");
  const add = (t: string) => {
    setTags(parseTags([...tags, t].join(",")));
    setDraft("");
  };
  const remove = (t: string) => setTags(tags.filter((x) => x !== t));
  const has = new Set(tags.map((t) => t.toLowerCase()));
  const free = suggestions.filter((s) => !has.has(s.toLowerCase()));

  return (
    <div className="grid gap-2">
      <input type="hidden" name={name} value={[...tags, draft].join(",")} />
      <div className="field flex flex-wrap items-center gap-1.5 focus-within:outline-2 focus-within:outline-primary">
        {tags.map((t) => (
          <span key={t} className="chip inline-flex items-center gap-1 bg-primary-soft py-0.5 text-sm text-primary">
            {t}
            <button type="button" onClick={() => remove(t)} aria-label={`Retirer ${t}`} className="leading-none opacity-70 hover:opacity-100">×</button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // ne soumet pas le formulaire
              add(draft);
            } else if (e.key === "Backspace" && !draft && tags.length) remove(tags[tags.length - 1]);
          }}
          onBlur={() => draft && add(draft)}
          placeholder={tags.length ? "" : "PayPal, Lydia…"}
          aria-label="Ajouter un tag"
          className="min-w-24 flex-1 bg-transparent font-normal outline-none"
        />
      </div>
      {free.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {free.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="chip border border-line py-0.5 text-sm font-medium text-muted">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
