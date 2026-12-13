"use client";

import { Trash } from "@phosphor-icons/react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/firebase/client";
import { removerAdmin } from "../actions";
import { useAdmin, useColecao } from "../contexto";

function iniciais(texto: string) {
  return texto
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function AdminsPage() {
  const { user } = useAdmin();
  const admins = useColecao<{ nome?: string }>("admins") ?? [];
  const [alvo, setAlvo] = useState<string | null>(null);

  async function liberar(form: FormData) {
    const email = String(form.get("email")).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return void toast.error("Esse e-mail não parece válido.");
    if (admins.some((a) => a.id === email)) return void toast.info(`${email} já tem acesso.`);
    await setDoc(doc(db, "admins", email), { adicionadoPor: user.email!.toLowerCase(), criadoEm: serverTimestamp() });
    toast.success(`Acesso liberado para ${email}.`);
  }

  async function remover() {
    if (!alvo) return;
    const { erro } = await removerAdmin(await user.getIdToken(), alvo);
    if (erro) toast.error(erro);
    else toast.success(`Acesso de ${alvo} removido.`);
    setAlvo(null);
  }

  return (
    <section className="max-w-2xl">
      <h1 className="text-5xl">Quem cuida do Adote</h1>
      <ul className="mt-8 divide-y divide-border">
        {admins.map((a) => (
          <li key={a.id} className="flex items-center gap-4 py-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-menta font-heading text-folha-escura">
              {iniciais(a.nome ?? a.id)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{a.nome ?? "Ainda não entrou no painel"}</span>
              <span className="block truncate text-sm text-muted-foreground">{a.id}</span>
            </span>
            <Button variant="ghost" size="icon" aria-label={`Remover acesso de ${a.id}`} onClick={() => setAlvo(a.id)}>
              <Trash className="size-5" />
            </Button>
          </li>
        ))}
      </ul>

      <form action={liberar} className="mt-6 space-y-2">
        <Label htmlFor="email">Liberar acesso para outro e-mail</Label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input id="email" name="email" type="email" placeholder="nome@gmail.com" className="flex-1" />
          <Button type="submit">Liberar acesso</Button>
        </div>
      </form>

      <AlertDialog open={!!alvo} onOpenChange={(aberto) => !aberto && setAlvo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover o acesso de {alvo}?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa pessoa não vai mais conseguir entrar no painel. Dá para liberar de novo depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter acesso</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remover}>
              Remover acesso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
