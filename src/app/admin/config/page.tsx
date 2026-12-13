"use client";

import { doc, getDoc, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/firebase/client";
import { normalizarWhatsapp } from "@/lib/medidas";
import { CONFIG_VAZIA, type Config } from "@/lib/tipos";
import { avisarSite } from "../contexto";
import { DadosTeste } from "./dados-teste";

const REF = () => doc(db, "config", "site");

export default function ConfigPage() {
  const [c, setC] = useState<Config | null>(null);

  useEffect(() => {
    getDoc(REF()).then((s) => setC({ ...CONFIG_VAZIA, ...(s.data() as Partial<Config>) }));
  }, []);

  if (!c) return <p className="text-muted-foreground">Carregando…</p>;
  const set = (k: keyof Config) => (e: { target: { value: string } }) => setC({ ...c, [k]: e.target.value });

  async function salvar() {
    const dados = { ...c!, emailCentral: c!.emailCentral.trim().toLowerCase(), pixChave: c!.pixChave.trim() };
    if (dados.whatsappCentral) {
      dados.whatsappCentral = normalizarWhatsapp(dados.whatsappCentral);
      if (!dados.whatsappCentral) return void toast.error("WhatsApp central inválido. Use DDD + número.");
    }
    await setDoc(REF(), dados);
    avisarSite();
    toast.success("Configurações salvas.");
  }

  return (
    <section className="max-w-2xl">
      <h1 className="text-5xl">Configurações</h1>

      <h2 className="mt-10 text-2xl">Pix para doações</h2>
      <div className="mt-4 space-y-4">
        <Linha id="pixChave" rotulo="Chave Pix (e-mail, celular, CPF/CNPJ ou chave aleatória)" value={c.pixChave} onChange={set("pixChave")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Linha id="pixNome" rotulo="Nome de quem recebe" value={c.pixNome} onChange={set("pixNome")} />
          <Linha id="pixCidade" rotulo="Cidade de quem recebe" value={c.pixCidade} onChange={set("pixCidade")} />
        </div>
        <p className="text-sm text-muted-foreground">O nome e a cidade aparecem no app do banco de quem doa.</p>
      </div>

      <h2 className="mt-10 text-2xl">Contato central</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Linha id="whatsappCentral" rotulo="WhatsApp central" inputMode="tel" value={c.whatsappCentral} onChange={set("whatsappCentral")} />
        <Linha id="emailCentral" rotulo="E-mail central" type="email" value={c.emailCentral} onChange={set("emailCentral")} />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        O WhatsApp central atende quando o responsável por um animal não tem número. O e-mail central recebe as inscrições de lar temporário e os avisos de animais sem responsável.
      </p>

      <h2 className="mt-10 text-2xl">Textos do site</h2>
      <div className="mt-4 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="textoDoar">Página Doar: para onde vai o dinheiro</Label>
          <Textarea id="textoDoar" value={c.textoDoar} onChange={set("textoDoar")} placeholder="Deixe vazio para usar o texto padrão." />
        </div>
        <div className="space-y-2">
          <Label htmlFor="textoLar">Página Ser lar temporário: como funciona</Label>
          <Textarea id="textoLar" value={c.textoLar} onChange={set("textoLar")} placeholder="Deixe vazio para usar o texto padrão." />
        </div>
      </div>

      <Button size="lg" className="mt-10" onClick={salvar}>
        Salvar configurações
      </Button>

      {process.env.NODE_ENV === "development" && <DadosTeste />}
    </section>
  );
}

function Linha({ id, rotulo, ...props }: { id: string; rotulo: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input id={id} {...props} />
    </div>
  );
}
