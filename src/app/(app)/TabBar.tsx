"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

const TABS = [
  { segment: null, href: "/", label: "Abonnements", icon: "M4 6h16M4 12h16M4 18h10" },
  {
    segment: "budget",
    href: "/budget",
    label: "Budget",
    icon: "M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.01",
  },
  {
    segment: "config",
    href: "/config",
    label: "Réglages",
    icon: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  },
];

export function Tabs({ active }: { active?: string | null }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-2xl grid-cols-3">
        {TABS.map((t) => {
          const on = active !== undefined && t.segment === active;
          // Onglet à droite de l'onglet actuel : la page glisse vers la gauche, et inversement.
          const from = TABS.findIndex((x) => x.segment === active);
          const direction = from === -1 || TABS.indexOf(t) < from ? "nav-back" : "nav-forward";
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                transitionTypes={[direction]}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2 text-xs font-semibold ${on ? "text-primary" : "text-muted"}`}
              >
                <span className={`rounded-full px-5 py-1 ${on ? "bg-primary-soft" : ""}`}>
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                    <path d={t.icon} />
                  </svg>
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TabBar() {
  return <Tabs active={useSelectedLayoutSegment()} />;
}
