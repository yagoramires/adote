"use client";

import { HandHeart } from "@phosphor-icons/react";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { enviarInteresse, type RespostaForm } from "@/app/acoes";
import { Aceite, Armadilha, Campo } from "./campos";

export function FormInteresse({ slug, nome }: { slug: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  const [resp, acao, enviando] = useActionState<RespostaForm, FormData>(enviarInteresse, {});

  if (resp.ok)
    return (
      <p role="status" className="mt-6 rounded-2xl bg-menta p-5 text-folha-escura">
        Recebemos seu interesse em {nome}! Quem cuida de {nome} vai te chamar no WhatsApp. Se quiser adiantar, use o botão
        de WhatsApp acima.
      </p>
    );

  if (!aberto)
    return (
      <Button size="lg" variant="secondary" className="mt-3" onClick={() => setAberto(true)}>
        <HandHeart weight="fill" data-icon="inline-start" />
        Quero adotar
      </Button>
    );

  return (
    <form
      // Com `action`, o React limpa o formulário mesmo quando o servidor devolve erro; assim o que foi digitado fica
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }} className="relative mt-6 space-y-4 rounded-2xl bg-capim p-5 ring-1 ring-border">
      <h2 className="text-2xl">Quero adotar {nome}</h2>
      <input type="hidden" name="slug" value={slug} />
      <Armadilha />
      <Campo id="nome" rotulo="Seu nome" autoComplete="name" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="cidade" rotulo="Cidade" autoComplete="address-level2" required />
        <Campo id="bairro" rotulo="Bairro" required />
      </div>
      <Campo id="whatsapp" rotulo="WhatsApp com DDD" inputMode="tel" autoComplete="tel" placeholder="11 91234-5678" required />
      <Campo id="email" rotulo="E-mail (opcional, para avisarmos se ele for adotado)" type="email" autoComplete="email" />
      <div className="space-y-2">
        <Label htmlFor="mensagem">Conte um pouco sobre você e sua casa (opcional)</Label>
        <Textarea id="mensagem" name="mensagem" maxLength={1000} />
      </div>
      <Aceite />
      {resp.erro && (
        <p role="alert" className="font-semibold text-destructive">
          {resp.erro}
        </p>
      )}
      <Button type="submit" size="lg" disabled={enviando}>
        {enviando ? "Enviando…" : "Enviar interesse"}
      </Button>
    </form>
  );
}
