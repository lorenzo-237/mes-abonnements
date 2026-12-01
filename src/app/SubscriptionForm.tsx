"use client";

import { useState } from "react";
import { FREQUENCIES, formatDate, formatEUR, isFrequency, monthlyCents, nextPayment, parseAmountToCents, todayUTC } from "@/lib/billing";
import type { PaymentOption } from "./(app)/formOptions";
import { PaymentChips } from "./PaymentChips";
import { ClearableDate } from "./ClearableDate";
import { KNOWN_SERVICES } from "./services";

type Values = {
  name: string;
  amountCents: number;
  frequency: string;
  startDate: Date;
  endedAt: Date | null;
  accountId: number;
  cardId: number | null;
  paidVia: string | null;
  store: string | null;
  emailId: number | null;
  wantCancel: boolean;
  category: string | null;
  notes: string | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const chip =
  "chip border border-line bg-surface py-1.5 text-sm text-ink peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-primary";

// Formulaire d'abonnement : l'essentiel d'abord (nom, montant, fréquence, moyen de paiement, début),
// le reste replié dans « Plus d'options ». Aperçu en direct de l'équivalent mensuel et du prochain prélèvement.
export function SubscriptionForm({
  action,
  payments,
  emails,
  values,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  payments: PaymentOption[];
  emails: { id: number; address: string }[];
  values?: Values;
  submitLabel: string;
}) {
  const v = values;
  const [amount, setAmount] = useState(v ? (v.amountCents / 100).toFixed(2).replace(".", ",") : "");
  const [frequency, setFrequency] = useState(v?.frequency ?? "MONTHLY");
  const [start, setStart] = useState(v ? iso(v.startDate) : iso(todayUTC()));
  const [category, setCategory] = useState(v?.category ?? "");

  // Service connu tapé dans le nom : propose sa catégorie et sa fréquence (sans écraser une catégorie déjà saisie).
  function onName(name: string) {
    const known = KNOWN_SERVICES.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    if (!known || v) return;
    if (!category) setCategory(known.category);
    setFrequency(known.frequency);
  }

  const cents = parseAmountToCents(amount);
  const startDate = new Date(start + "T00:00:00Z");
  const preview =
    cents !== null && isFrequency(frequency) && !isNaN(startDate.getTime())
      ? `≈ ${formatEUR(monthlyCents(cents, frequency))} /mois · prochain prélèvement le ${formatDate(nextPayment(startDate, frequency))}`
      : null;

  return (
    <form action={action} className="space-y-4">
      <input name="name" required defaultValue={v?.name} list="services" onChange={(e) => onName(e.target.value)}
        placeholder="Nom : Netflix, OVH monsite.fr…" aria-label="Nom" className="field text-lg font-semibold" />

      <label className="relative block">
        <span className="sr-only">Montant</span>
        <input name="amount" required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00"
          className="field pr-10 text-3xl font-bold tabular-nums" />
        <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-2xl font-bold text-muted" aria-hidden>€</span>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Fréquence</legend>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(FREQUENCIES).map(([key, f]) => (
            <label key={key} className="cursor-pointer">
              <input type="radio" name="frequency" value={key} checked={frequency === key} onChange={() => setFrequency(key)} className="peer sr-only" />
              <span className={chip}>{f.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <PaymentChips options={payments} defaultValue={v ? (v.cardId ? `card:${v.cardId}` : `account:${v.accountId}`) : undefined} />

      <label className="grid gap-1 text-sm font-medium">
        <span>Début <span className="font-normal text-muted">(premier prélèvement à suivre)</span></span>
        <input type="date" name="startDate" required value={start} onChange={(e) => setStart(e.target.value)} className="field" />
      </label>

      {preview && <p className="rounded-xl bg-primary-soft px-3 py-2 text-sm font-medium text-primary">{preview}</p>}

      <details className="rounded-xl border border-line p-3" open={!!v?.endedAt}>
        <summary className="cursor-pointer text-sm font-semibold">Plus d&apos;options</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">
            Catégorie
            <input name="category" list="categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Streaming, Domaine…" className="field" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            <span>Payé via <span className="font-normal text-muted">(vide = direct)</span></span>
            <input name="paidVia" list="paid-vias" defaultValue={v?.paidVia ?? ""} placeholder="PayPal, Lydia…" className="field" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            <span>Plateforme <span className="font-normal text-muted">(où il est souscrit)</span></span>
            <input name="store" list="stores" defaultValue={v?.store ?? ""} placeholder="Google Play, App Store…" className="field" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Adresse mail du compte
            <select name="emailId" defaultValue={v?.emailId ?? ""} className="field">
              <option value="">— Aucune —</option>
              {emails.map((e) => <option key={e.id} value={e.id}>{e.address}</option>)}
            </select>
          </label>
          <div className="grid gap-1 text-sm font-medium">
            <span>Fin <span className="font-normal text-muted">(vide = en cours)</span></span>
            <ClearableDate name="endDate" label="Date de fin" defaultValue={v?.endedAt ? iso(v.endedAt) : ""} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
            <input type="checkbox" className="size-5 accent-primary" name="wantCancel" defaultChecked={v?.wantCancel} /> Souhaite résilier
          </label>
          <label className="grid gap-1 text-sm font-medium sm:col-span-2">
            Notes
            <input name="notes" defaultValue={v?.notes ?? ""} className="field" />
          </label>
        </div>
      </details>

      <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pt-3 pb-1">
        <button className="btn w-full">{submitLabel}</button>
      </div>
    </form>
  );
}
