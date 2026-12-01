"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { MODULES } from "./modules";

// Bouton ☰ et panneau latéral (<dialog> natif) listant les modules.
export function ModulesMenu() {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-label="Ouvrir le menu des modules" className="btn btn-ghost size-10 shrink-0 p-0">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label="Modules"
        onClick={(e) => e.target === ref.current && close()} // clic sur le fond
        className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-surface p-0 text-ink"
      >
        <nav className="flex h-full flex-col gap-4 p-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Modules</h2>
            <button type="button" onClick={close} aria-label="Fermer" className="rounded-full px-2 text-2xl leading-none text-muted">×</button>
          </div>
          <ul className="space-y-1">
            {MODULES.map((m) => {
              const on = pathname === m.href || pathname.startsWith(m.href + "/");
              return (
                <li key={m.href}>
                  <Link href={m.href} onClick={close} transitionTypes={["nav-forward"]} aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl p-3 ${on ? "bg-primary-soft text-primary" : ""}`}>
                    <span className="text-2xl" aria-hidden>{m.emoji}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{m.label}</span>
                      <span className="block text-xs text-muted">{m.description}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-auto text-xs text-muted">D&apos;autres modules viendront s&apos;ajouter ici.</p>
        </nav>
      </dialog>
    </>
  );
}
