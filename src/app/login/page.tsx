import Link from "next/link";
import { Suspense } from "react";
import { login } from "../actions";
import { button, input } from "../SubscriptionForm";
import { AuthCard, Erreur } from "./AuthCard";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard action={login} title="Connexion">
      <input type="email" name="email" required autoFocus autoComplete="email" placeholder="Email" aria-label="Email" className={input} />
      <input type="password" name="password" required autoComplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe" className={input} />
      <Suspense>
        <Erreur searchParams={searchParams} messages={{ "1": "Email ou mot de passe incorrect." }} />
      </Suspense>
      <button className={button}>Se connecter</button>
      <p className="text-center text-sm text-muted">
        Pas encore de compte ? <Link href="/inscription" className="font-semibold text-primary">Créer un compte</Link>
      </p>
    </AuthCard>
  );
}
