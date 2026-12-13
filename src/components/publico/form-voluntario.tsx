"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { enviarVoluntario, type RespostaForm } from "@/app/acoes";
import { ACEITA, PORTES, TEMPOS } from "@/lib/tipos";
import { Aceite, Armadilha, Campo } from "./campos";

function Opcoes({ legenda, nome, opcoes, tipo = "radio" }: { legenda: string; nome: string; opcoes: Record<string, string>; tipo?: "radio" | "checkbox" }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legenda}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(opcoes).map(([v, r]) => (
          <label
            key={v}
            className="cursor-pointer rounded-full border border-input bg-card px-4 py-2 font-semibold transition-colors focus-within:ring-3 focus-within:ring-ring/50 has-checked:border-folha has-checked:bg-menta has-checked:text-folha-escura"
          >
            <input type={tipo} name={nome} value={v} className="sr-only" />
            {r}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FormVoluntario() {
  const [resp, acao, enviando] = useActionState<RespostaForm, FormData>(enviarVoluntario, {});

  if (resp.ok)
    return (
      <p role="status" className="rounded-2xl bg-menta p-6 text-lg text-folha-escura">
        Inscrição recebida, obrigado! Alguém do Adote vai te chamar no WhatsApp para conversar.
      </p>
    );

  return (
    <form
      // Com `action`, o React limpa o formulário mesmo quando o servidor devolve erro; assim o que foi digitado fica
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }} className="relative space-y-6">
      <Armadilha />
      <Campo id="nome" rotulo="Seu nome" autoComplete="name" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="whatsapp" rotulo="WhatsApp com DDD" inputMode="tel" autoComplete="tel" placeholder="11 91234-5678" required />
        <Campo id="email" rotulo="E-mail (opcional)" type="email" autoComplete="email" />
        <Campo id="cidade" rotulo="Cidade" autoComplete="address-level2" required />
        <Campo id="bairro" rotulo="Bairro" required />
      </div>
      <Opcoes legenda="Pode receber" nome="aceita" opcoes={ACEITA} />
      <Opcoes legenda="Portes que cabem na sua casa" nome="portes" opcoes={PORTES} tipo="checkbox" />
      <Opcoes legenda="Já tem outros animais?" nome="temOutrosAnimais" opcoes={{ sim: "Sim", nao: "Não" }} />
      <Opcoes legenda="Por quanto tempo pode ficar com um bichinho" nome="tempo" opcoes={TEMPOS} />
      <div className="space-y-2">
        <Label htmlFor="mensagem">Algo mais que a gente deva saber? (opcional)</Label>
        <Textarea id="mensagem" name="mensagem" maxLength={1000} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="whatsappPublico" className="mt-1 size-4 accent-folha" />
        <span>
          Aceito que meu WhatsApp apareça no site, nos animais que estiverem comigo, para quem quiser adotar falar
          direto comigo.
        </span>
      </label>
      <Aceite />
      {resp.erro && (
        <p role="alert" className="font-semibold text-destructive">
          {resp.erro}
        </p>
      )}
      <Button type="submit" size="lg" disabled={enviando}>
        {enviando ? "Enviando…" : "Quero ser lar temporário"}
      </Button>
    </form>
  );
}
