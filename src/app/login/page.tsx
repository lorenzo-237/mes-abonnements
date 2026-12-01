import Link from "next/link";
import { Suspense } from "react";
import { login, startDemo } from "../actions";
import { AuthCard, Erreur } from "./AuthCard";

const input = "field";
const button = "btn";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard action={login} title="Connexion" footer={
      <form action={startDemo} className="card grid w-full max-w-xs gap-2 p-4 text-center">
        <button className="btn btn-ghost w-full">🧪 Essayer la démo</button>
        <p className="text-xs text-muted">Un espace rempli de données fictives, rien que pour toi, effacé au bout de 24 h. Sans inscription.</p>
      </form>
    }>
      <input type="email" name="email" required autoFocus autoComplete="email" placeholder="Email" aria-label="Email" className={input} />
      <input type="password" name="password" required autoComplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe" className={input} />
      <Suspense>
        <Erreur searchParams={searchParams} messages={{ "1": "Email ou mot de passe incorrect.", demo: "Trop de démos en cours, réessaie un peu plus tard." }} />
      </Suspense>
      <button className={button}>Se connecter</button>
      <p className="text-center text-sm text-muted">
        Pas encore de compte ? <Link href="/inscription" className="font-semibold text-primary">Créer un compte</Link>
      </p>
    </AuthCard>
  );
}
