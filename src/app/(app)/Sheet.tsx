"use client";

import { Fragment, useEffect, useRef, useState } from "react";

// Panneau du bas (<dialog> natif : fond, Échap et focus gérés par le navigateur), ouvert par un bouton déclencheur.
// Il se ferme dès qu'un formulaire qu'il contient est envoyé, et son contenu repart de zéro à chaque ouverture.
// Le bouton « retour » (téléphone, navigateur) ferme la sheet au lieu de quitter la page : l'ouverture ajoute une
// entrée d'historique (même URL), que l'on retire si la sheet est fermée autrement.
export function Sheet({
  trigger,
  triggerClassName,
  triggerLabel,
  title,
  children,
}: {
  trigger: React.ReactNode;
  triggerClassName: string;
  triggerLabel?: string;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const historyEntry = useRef(false); // une entrée d'historique a été ajoutée pour cette sheet et n'a pas été consommée
  const [openCount, setOpenCount] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    const onBack = () => {
      if (!historyEntry.current) return;
      historyEntry.current = false; // « retour » vient de consommer l'entrée
      dialog?.close();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      // Page masquée ou quittée (Next garde les onglets visités en mémoire) : ne pas laisser la sheet ouverte.
      historyEntry.current = false;
      dialog?.close();
    };
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label={triggerLabel}
        onClick={() => {
          setOpenCount((n) => n + 1);
          ref.current?.showModal();
          window.history.pushState(null, "", window.location.href);
          historyEntry.current = true;
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClose={() => {
          // Fermée par ×, le fond, Échap ou l'envoi : retirer l'entrée ajoutée à l'ouverture.
          if (historyEntry.current) {
            historyEntry.current = false;
            window.history.back();
          }
        }}
        onSubmit={() => ref.current?.close()}
        onClick={(e) => e.target === ref.current && ref.current.close()} // clic sur le fond
        className="mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-2xl rounded-t-3xl bg-surface p-0 text-ink backdrop:bg-black/40"
      >
        <div className="space-y-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-line" aria-hidden />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Fermer" className="rounded-full px-2 text-2xl leading-none text-muted">×</button>
          </div>
          <Fragment key={openCount}>{children}</Fragment>
        </div>
      </dialog>
    </>
  );
}
