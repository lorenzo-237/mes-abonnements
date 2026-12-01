export function AuthCard({ action, title, children, footer }: {
  action: (formData: FormData) => Promise<void>;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode; // sous la carte, hors du formulaire
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <form action={action} className="card grid w-full max-w-xs gap-4 p-6">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-xl font-bold text-on-primary" aria-hidden>€</span>
        <h1 className="text-center text-xl font-bold">{title}</h1>
        {children}
      </form>
      {footer}
    </main>
  );
}

// Message d'erreur lu dans ?erreur=… (dans un Suspense : les searchParams ne sont connus qu'à la requête).
export async function Erreur({ searchParams, messages }: { searchParams: Promise<{ erreur?: string | string[] }>; messages: Record<string, string> }) {
  const { erreur } = await searchParams;
  const message = typeof erreur === "string" ? messages[erreur] : undefined;
  return message && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-center text-sm text-danger">{message}</p>;
}
