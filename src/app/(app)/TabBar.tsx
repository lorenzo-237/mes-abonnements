"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

const TABS = [
  { segment: null, href: "/", label: "Abonnements", icon: "M4 6h16M4 12h16M4 18h10" },
  {
    segment: "jeux",
    href: "/jeux",
    label: "Jeux",
    icon: "M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4a2 2 0 0 1 1.4-.6h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.3a4 4 0 0 0-4-3.7z",
  },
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
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {TABS.map((t) => {
          const on = active !== undefined && t.segment === active;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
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
