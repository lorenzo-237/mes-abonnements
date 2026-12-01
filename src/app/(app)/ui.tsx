import { ViewTransition } from "react";
import { formatEUR, type CardStatus, type accountRecap } from "@/lib/billing";
import { ThemeToggle } from "./ThemeToggle";
import { ModulesMenu } from "./ModulesMenu";

export const statusChip: Record<CardStatus, string> = {
  expired: "bg-danger-soft text-danger",
  soon: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
};

// Couleurs du top 6 (classes écrites en entier pour que Tailwind les génère).
export const rankStyle: Record<number, { card: string; avatar: string }> = {
  1: { card: "border-rank-1/60 bg-rank-1/10", avatar: "bg-rank-1 text-surface" },
  2: { card: "border-rank-2/60 bg-rank-2/10", avatar: "bg-rank-2 text-surface" },
  3: { card: "border-rank-3/60 bg-rank-3/10", avatar: "bg-rank-3 text-surface" },
  4: { card: "border-rank-4/60 bg-rank-4/10", avatar: "bg-rank-4 text-surface" },
  5: { card: "border-rank-5/60 bg-rank-5/10", avatar: "bg-rank-5 text-surface" },
  6: { card: "border-rank-6/60 bg-rank-6/10", avatar: "bg-rank-6 text-surface" },
};

// Bilan mensuel d'un compte : reste en gros (vert/rouge), détail, et montant à virer s'il manque.
export function RecapLines({ recap }: { recap: ReturnType<typeof accountRecap> }) {
  const positive = recap.restCents >= 0;
  return (
    <>
      <p className={`text-3xl font-bold tabular-nums ${positive ? "text-ok" : "text-danger"}`}>
        {formatEUR(recap.restCents)}<span className="text-sm font-normal text-muted"> reste /mois</span>
      </p>
      <dl className="space-y-0.5 text-sm tabular-nums">
        <div className="flex justify-between"><dt className="text-muted">Entrées</dt><dd className="text-ok">+ {formatEUR(recap.inCents)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Abonnements</dt><dd>− {formatEUR(recap.subsCents)}</dd></div>
        {recap.transfersOutCents > 0 && (
          <div className="flex justify-between"><dt className="text-muted">Virements vers mes comptes</dt><dd>− {formatEUR(recap.transfersOutCents)}</dd></div>
        )}
      </dl>
      {!positive && (
        <p className="rounded-xl bg-danger-soft p-2 text-sm text-danger">
          À virer : <strong>{formatEUR(-recap.restCents)}</strong> par mois pour couvrir les abonnements.
        </p>
      )}
    </>
  );
}

export function Loading() {
  return <p className="card animate-pulse p-6 text-center text-muted">Chargement…</p>;
}

// Glissement horizontal entre pages (types posés par les liens : nav-forward / nav-back), à placer dans chaque page.tsx.
const slide = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={slide} exit={slide} default="none">
      <div className="space-y-6">{children}</div>
    </ViewTransition>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <ModulesMenu />
      <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight">{children}</h1>
      <ThemeToggle />
    </div>
  );
}
