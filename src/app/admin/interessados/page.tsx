"use client";

import { EnvelopeSimple, Trash, WhatsappLogo } from "@phosphor-icons/react";
import { deleteDoc, doc, updateDoc, writeBatch } from "firebase/firestore";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { db } from "@/lib/firebase/client";
import { formatarWhatsapp } from "@/lib/medidas";
import { STATUS_INTERESSE, type Animal, type Interessado, type StatusInteresse } from "@/lib/tipos";
import { avisarInteressados } from "../actions";
import { useAdmin, useColecao } from "../contexto";

type ComId<T> = T & { id: string };

const wa = (numero: string, texto: string) => `https://wa.me/55${numero}?text=${encodeURIComponent(texto)}`;

export default function InteressadosPage() {
  const interessados = useColecao<Interessado>("interessados");
  const animais = useColecao<Animal>("animais") ?? [];
  const [recusando, setRecusando] = useState<ComId<Interessado> | null>(null);

  const grupos = animais
    .map((a) => ({ animal: a, lista: (interessados ?? []).filter((i) => i.animalId === a.id) }))
    .filter((g) => g.lista.length > 0)
    // Adotados com pendência primeiro, depois quem tem mais novos
    .sort((x, y) => Number(y.animal.status === "adotado") - Number(x.animal.status === "adotado") || novos(y.lista) - novos(x.lista));

  async function recusar() {
    if (!recusando) return;
    await deleteDoc(doc(db, "interessados", recusando.id));
    toast.success(`Dados de ${recusando.nome} apagados.`);
    setRecusando(null);
  }

  return (
    <section>
      <h1 className="text-5xl">Interessados</h1>
      {interessados?.length === 0 && (
        <p className="mt-8 max-w-[52ch] text-muted-foreground">
          Ninguém preencheu o formulário de adoção ainda. Quando alguém preencher, aparece aqui e o responsável pelo
          animal recebe um e-mail.
        </p>
      )}

      <div className="mt-10 space-y-14">
        {grupos.map(({ animal, lista }) => (
          <section key={animal.id} aria-labelledby={`g-${animal.id}`}>
            <h2 id={`g-${animal.id}`} className="text-3xl">
              {animal.nome}{" "}
              <span className="align-middle font-sans text-base font-semibold text-muted-foreground">
                {lista.length} {lista.length === 1 ? "interessado" : "interessados"}
              </span>
            </h2>
            {animal.status === "adotado" && <AvisoAdocao animal={animal} lista={lista} />}
            <ul className="mt-5 space-y-4">
              {lista.map((i) => (
                <CartaoInteressado key={i.id} i={i} animal={animal} onRecusar={() => setRecusando(i)} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <AlertDialog open={!!recusando} onOpenChange={(aberto) => !aberto && setRecusando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recusar {recusando?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>Os dados dessa pessoa são apagados na hora e não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={recusar}>
              Recusar e apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

const novos = (l: Interessado[]) => l.filter((i) => i.status === "novo").length;

function CartaoInteressado({ i, animal, onRecusar }: { i: ComId<Interessado>; animal: ComId<Animal>; onRecusar: () => void }) {
  const [anotacoes, setAnotacoes] = useState(i.anotacoes);
  return (
    <li className="rounded-2xl bg-card p-5 ring-1 ring-border">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-heading text-xl text-folha-escura">
            {i.nome}
            {i.status === "novo" && <span className="ml-2 rounded-full bg-caramelo px-2 py-0.5 align-middle font-sans text-sm font-semibold">Novo</span>}
          </p>
          <p className="text-sm text-muted-foreground">
            {i.bairro}, {i.cidade}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={wa(i.whatsapp, `Oi, ${i.nome}! Aqui é do Adote, sobre o seu interesse em adotar ${animal.nome}.`)}
            target="_blank"
            rel="noopener"
            className={buttonVariants({ variant: "outline" })}
          >
            <WhatsappLogo weight="fill" data-icon="inline-start" />
            {formatarWhatsapp(i.whatsapp)}
          </a>
          {i.email && (
            <a href={`mailto:${i.email}`} className={buttonVariants({ variant: "ghost" })}>
              <EnvelopeSimple data-icon="inline-start" />
              E-mail
            </a>
          )}
        </div>
      </div>
      {i.mensagem && <p className="mt-3 max-w-[65ch] whitespace-pre-line">{i.mensagem}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ToggleGroup
          variant="outline"
          aria-label={`Situação de ${i.nome}`}
          value={[i.status]}
          onValueChange={(v) => v[0] && updateDoc(doc(db, "interessados", i.id), { status: v[0] as StatusInteresse })}
        >
          {Object.entries(STATUS_INTERESSE).map(([v, r]) => (
            <ToggleGroupItem key={v} value={v}>
              {r}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button variant="ghost" onClick={onRecusar}>
          <Trash data-icon="inline-start" />
          Recusar
        </Button>
      </div>
      <Textarea
        aria-label={`Anotações sobre ${i.nome}`}
        placeholder="Anotações (só o painel vê)"
        className="mt-3 min-h-16"
        value={anotacoes}
        onChange={(e) => setAnotacoes(e.target.value)}
        onBlur={() => anotacoes !== i.anotacoes && updateDoc(doc(db, "interessados", i.id), { anotacoes })}
      />
    </li>
  );
}

/** Animal já adotado com interessados: avisar os outros e então apagar todos os dados. */
function AvisoAdocao({ animal, lista }: { animal: ComId<Animal>; lista: ComId<Interessado>[] }) {
  const { user } = useAdmin();
  const [adotante, setAdotante] = useState<string | null>(lista.find((i) => i.status === "aprovado")?.id ?? null);
  const [enviando, setEnviando] = useState(false);
  const outros = lista.filter((i) => i.id !== adotante);
  const semEmail = outros.filter((i) => !i.email);

  async function enviarEmails() {
    setEnviando(true);
    try {
      const n = await avisarInteressados(await user.getIdToken(), animal.id, adotante);
      toast.success(n === 0 ? "Ninguém deixou e-mail." : `${n} ${n === 1 ? "pessoa avisada" : "pessoas avisadas"} por e-mail.`);
    } catch {
      toast.error("Não deu para enviar os e-mails agora.");
    } finally {
      setEnviando(false);
    }
  }

  async function aviseiTodos() {
    const lote = writeBatch(db);
    lista.forEach((i) => lote.delete(doc(db, "interessados", i.id)));
    await lote.commit();
    toast.success(`Dados dos interessados em ${animal.nome} apagados.`);
  }

  return (
    <div className="mt-4 rounded-2xl bg-caramelo/25 p-5">
      <p className="font-semibold">A adoção de {animal.nome} aconteceu. Avise quem mais se interessou e depois apague os dados.</p>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Quem adotou (não recebe o aviso)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...lista.map((i) => ({ id: i.id as string | null, nome: i.nome })), { id: null, nome: "Outra pessoa" }].map((o) => (
            <label key={o.id ?? "outra"} className="cursor-pointer rounded-full border border-input bg-card px-4 py-2 font-semibold has-checked:border-folha has-checked:bg-menta">
              <input type="radio" name={`adotante-${animal.id}`} className="sr-only" checked={adotante === o.id} onChange={() => setAdotante(o.id)} />
              {o.nome}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={enviarEmails} disabled={enviando}>
          <EnvelopeSimple data-icon="inline-start" />
          {enviando ? "Enviando…" : "Avisar por e-mail"}
        </Button>
        {semEmail.map((i) => (
          <a
            key={i.id}
            href={wa(i.whatsapp, `Oi, ${i.nome}! Obrigado pelo interesse em ${animal.nome}. Essa adoção já aconteceu, mas tem outros bichinhos esperando: ${location.origin}`)}
            target="_blank"
            rel="noopener"
            className={buttonVariants({ variant: "outline" })}
          >
            <WhatsappLogo weight="fill" data-icon="inline-start" />
            Avisar {i.nome}
          </a>
        ))}
        <Button variant="destructive" onClick={aviseiTodos}>
          Avisei todos, apagar dados
        </Button>
      </div>
    </div>
  );
}
