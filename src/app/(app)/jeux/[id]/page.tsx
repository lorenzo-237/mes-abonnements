import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { deleteGame, updateGame } from "@/app/actions";
import { Loading } from "../../ui";
import { GameForm } from "../GameForm";

export default function EditGamePage({ params }: PageProps<"/jeux/[id]">) {
  return (
    <>
      <Link href="/jeux" className="text-sm font-medium text-primary">← Retour</Link>
      <Suspense fallback={<Loading />}>
        <Edit params={params} />
      </Suspense>
    </>
  );
}

async function Edit({ params }: Pick<PageProps<"/jeux/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const userId = await requireUser();
  const [game, emails] = await Promise.all([
    prisma.game.findFirst({ where: { id, userId } }),
    prisma.emailAddress.findMany({ where: { userId }, orderBy: { address: "asc" }, select: { id: true, address: true } }),
  ]);
  if (!game) notFound();

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{game.emoji} {game.name}</h1>
      <div className="card p-5">
        <GameForm action={updateGame.bind(null, id)} emails={emails} values={game} submitLabel="Enregistrer" />
      </div>
      <form action={deleteGame.bind(null, id)} className="card p-4">
        <button className="btn btn-ghost text-danger">Supprimer ce jeu</button>
      </form>
    </>
  );
}
