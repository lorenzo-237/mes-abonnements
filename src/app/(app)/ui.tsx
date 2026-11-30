import type { CardStatus } from "@/lib/billing";

export const statusChip: Record<CardStatus, string> = {
  expired: "bg-danger-soft text-danger",
  soon: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
};

export function Loading() {
  return <p className="card animate-pulse p-6 text-center text-muted">Chargement…</p>;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-2xl font-bold tracking-tight">{children}</h1>;
}
