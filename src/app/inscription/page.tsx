import Link from "next/link";
import { Suspense } from "react";
import { signup } from "../actions";
import { button, input } from "../SubscriptionForm";
import { AuthCard, Erreur } from "../login/AuthCard";

const MESSAGES = {
  email: "Adresse mail invalide.",
  court: "Le mot de passe doit faire au moins 8 caractères.",
  different: "Les deux mots de passe ne correspondent pas.",
  pris: "Un compte existe déjà avec cet email.",
};

export default function SignupPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <AuthCard action={signup} title="Créer un compte">
      <input type="email" name="email" required autoFocus autoComplete="email" placeholder="Email" aria-label="Email" className={input} />
      <input type="password" name="password" required minLength={8} autoComplete="new-password" placeholder="Mot de passe (8 caractères min.)" aria-label="Mot de passe" className={input} />
      <input type="password" name="confirm" required minLength={8} autoComplete="new-password" placeholder="Confirme le mot de passe" aria-label="Confirmation du mot de passe" className={input} />
      <Suspense>
        <Erreur searchParams={searchParams} messages={MESSAGES} />
      </Suspense>
      <button className={button}>Créer mon compte</button>
      <p className="text-center text-sm text-muted">
        Déjà un compte ? <Link href="/login" className="font-semibold text-primary">Se connecter</Link>
      </p>
    </AuthCard>
  );
}
