import type { CardStatus } from "@/lib/billing";
import { ThemeToggle } from "./ThemeToggle";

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

export function Loading() {
  return <p className="card animate-pulse p-6 text-center text-muted">Chargement…</p>;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{children}</h1>
      <ThemeToggle />
    </div>
  );
}
