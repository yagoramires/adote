"use client";

import { House, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { addDoc, collection, deleteDoc, doc, updateDoc } from "firebase/firestore";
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
import { Switch } from "@/components/ui/switch";
import { db } from "@/lib/firebase/client";
import { formatarWhatsapp, normalizarWhatsapp } from "@/lib/medidas";
import type { Animal, Lar } from "@/lib/tipos";
import { avisarSite, useColecao } from "../contexto";

type LarComId = Lar & { id: string };

export default function LaresPage() {
  const lares = useColecao<Lar>("lares");
  const animais = useColecao<Animal>("animais") ?? [];
  const [editando, setEditando] = useState<LarComId | "novo" | null>(null);
  const [apagando, setApagando] = useState<LarComId | null>(null);

  const hospedes = (id: string) => animais.filter((a) => a.larId === id);

  async function apagar() {
    if (!apagando) return;
    await deleteDoc(doc(db, "lares", apagando.id));
    avisarSite();
    toast.success(`Lar de ${apagando.nome} apagado.`);
    setApagando(null);
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">Lares temporários</h1>
        {editando === null && (
          <Button onClick={() => setEditando("novo")}>
            <Plus weight="bold" data-icon="inline-start" />
            Cadastrar lar
          </Button>
        )}
      </div>

      {editando !== null && (
        <FormLar
          key={editando === "novo" ? "novo" : editando.id}
          lar={editando === "novo" ? null : editando}
          onFechar={() => setEditando(null)}
        />
      )}

      {lares?.length === 0 && editando === null && (
        <p className="mt-8 max-w-[52ch] text-muted-foreground">
          Nenhum lar cadastrado ainda. Cadastre aqui quem está cuidando dos animais, ou aprove uma inscrição de
          voluntário quando elas começarem a chegar.
        </p>
      )}

      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {lares?.map((l) => {
          const h = hospedes(l.id);
          return (
            <li key={l.id} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-start gap-3">
                <House weight="duotone" className="mt-1 size-6 shrink-0 text-caramelo-escuro" />
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-xl text-folha-escura">{l.nome}</p>
                  <p className="text-sm text-muted-foreground">
                    {l.bairro}, {l.cidade}
                  </p>
                  <p className="mt-2 text-sm">
                    {formatarWhatsapp(l.whatsapp)}{" "}
                    <span className="text-muted-foreground">
                      {l.whatsappPublico ? "(pode aparecer no site)" : "(não aparece no site)"}
                    </span>
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {h.length === 0 ? "Sem animais no momento" : `Cuidando de ${h.map((a) => a.nome).join(", ")}`}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" onClick={() => setEditando(l)}>
                  <PencilSimple data-icon="inline-start" />
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  disabled={h.length > 0}
                  title={h.length > 0 ? "Troque o lar dos animais antes de apagar" : undefined}
                  onClick={() => setApagando(l)}
                >
                  <Trash data-icon="inline-start" />
                  Apagar
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <AlertDialog open={!!apagando} onOpenChange={(aberto) => !aberto && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar o lar de {apagando?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              O nome e o WhatsApp dessa pessoa saem do sistema. Se ela puder receber outro bichinho depois, mantenha o
              cadastro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter para outro pet</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={apagar}>
              Apagar lar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}


function FormLar({ lar, onFechar }: { lar: LarComId | null; onFechar: () => void }) {
  const [publico, setPublico] = useState(lar?.whatsappPublico ?? false);

  async function salvar(form: FormData) {
    const dados: Lar = {
      nome: String(form.get("nome")).trim(),
      whatsapp: normalizarWhatsapp(String(form.get("whatsapp"))),
      cidade: String(form.get("cidade")).trim(),
      bairro: String(form.get("bairro")).trim(),
      whatsappPublico: publico,
    };
    if (!dados.nome || !dados.cidade || !dados.bairro) return void toast.error("Preencha nome, cidade e bairro.");
    if (!dados.whatsapp) return void toast.error("Coloque o WhatsApp com DDD, por exemplo 11 91234-5678.");
    if (lar) await updateDoc(doc(db, "lares", lar.id), dados);
    else await addDoc(collection(db, "lares"), dados);
    avisarSite();
    toast.success(lar ? "Lar atualizado." : `Lar de ${dados.nome} cadastrado.`);
    onFechar();
  }

  return (
    <form action={salvar} className="mt-8 max-w-xl space-y-5 rounded-2xl bg-card p-6 ring-1 ring-border">
      <h2 className="text-2xl">{lar ? `Editar lar de ${lar.nome}` : "Novo lar temporário"}</h2>
      <div className="space-y-2">
        <Label htmlFor="nome">Nome de quem cuida</Label>
        <Input id="nome" name="nome" defaultValue={lar?.nome} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="whatsapp">WhatsApp com DDD</Label>
        <Input id="whatsapp" name="whatsapp" inputMode="tel" defaultValue={lar?.whatsapp} placeholder="11 91234-5678" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="cidade">Cidade</Label>
          <Input id="cidade" name="cidade" defaultValue={lar?.cidade} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bairro">Bairro</Label>
          <Input id="bairro" name="bairro" defaultValue={lar?.bairro} />
        </div>
      </div>
      <label className="flex items-start gap-3">
        <Switch checked={publico} onCheckedChange={setPublico} className="mt-0.5" />
        <span>
          A pessoa aceita que o WhatsApp dela apareça no site
          <span className="block text-sm text-muted-foreground">
            Só aparece nos animais em que o admin escolher o lar como contato.
          </span>
        </span>
      </label>
      <div className="flex gap-2">
        <Button type="submit">{lar ? "Salvar lar" : "Cadastrar lar"}</Button>
        <Button type="button" variant="ghost" onClick={onFechar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
