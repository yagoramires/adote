"use client";

import { Check, Trash, WhatsappLogo } from "@phosphor-icons/react";
import { collection, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/firebase/client";
import { formatarWhatsapp } from "@/lib/medidas";
import { ACEITA, PORTES, TEMPOS, type Lar, type Voluntario } from "@/lib/tipos";
import { avisarSite, useColecao } from "../contexto";

export default function VoluntariosPage() {
  const voluntarios = useColecao<Voluntario>("voluntarios");

  async function aprovar(v: Voluntario & { id: string }) {
    // Vira lar e a inscrição some, no mesmo lote
    const lote = writeBatch(db);
    const lar: Lar = { nome: v.nome, whatsapp: v.whatsapp, cidade: v.cidade, bairro: v.bairro, whatsappPublico: v.whatsappPublico };
    lote.set(doc(collection(db, "lares")), lar);
    lote.delete(doc(db, "voluntarios", v.id));
    await lote.commit();
    avisarSite();
    toast.success(`${v.nome} agora é um lar temporário.`);
  }

  async function recusar(v: Voluntario & { id: string }) {
    await deleteDoc(doc(db, "voluntarios", v.id));
    toast.success(`Inscrição de ${v.nome} apagada.`);
  }

  return (
    <section>
      <h1 className="text-5xl">Voluntários de lar temporário</h1>
      {voluntarios?.length === 0 && (
        <p className="mt-8 max-w-[52ch] text-muted-foreground">
          Nenhuma inscrição pendente. Quem preencher o formulário de lar temporário aparece aqui.
        </p>
      )}
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {voluntarios?.map((v) => (
          <li key={v.id} className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <p className="font-heading text-xl text-folha-escura">{v.nome}</p>
            <p className="text-sm text-muted-foreground">
              {v.bairro}, {v.cidade}
            </p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Recebe</dt>
              <dd>{ACEITA[v.aceita]}</dd>
              <dt className="text-muted-foreground">Portes</dt>
              <dd>{v.portes.map((p) => PORTES[p]).join(", ")}</dd>
              <dt className="text-muted-foreground">Outros animais</dt>
              <dd>{v.temOutrosAnimais ? "Sim" : "Não"}</dd>
              <dt className="text-muted-foreground">Tempo</dt>
              <dd>{TEMPOS[v.tempo]}</dd>
              <dt className="text-muted-foreground">WhatsApp no site</dt>
              <dd>{v.whatsappPublico ? "Aceita" : "Não aceita"}</dd>
            </dl>
            {v.mensagem && <p className="mt-3 whitespace-pre-line">{v.mensagem}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={`https://wa.me/55${v.whatsapp}?text=${encodeURIComponent(`Oi, ${v.nome}! Aqui é do Adote, sobre a sua inscrição para lar temporário.`)}`}
                target="_blank"
                rel="noopener"
                className={buttonVariants({ variant: "outline" })}
              >
                <WhatsappLogo weight="fill" data-icon="inline-start" />
                {formatarWhatsapp(v.whatsapp)}
              </a>
              <Button onClick={() => aprovar(v)}>
                <Check weight="bold" data-icon="inline-start" />
                Aprovar como lar
              </Button>
              <Button variant="ghost" onClick={() => recusar(v)}>
                <Trash data-icon="inline-start" />
                Recusar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
