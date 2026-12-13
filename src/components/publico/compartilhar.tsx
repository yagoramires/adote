"use client";

import { ShareNetwork } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export async function compartilharAnimal(nome: string, caminho: string) {
  const url = new URL(caminho, location.origin).toString();
  if (navigator.share) {
    // Cancelar o menu de compartilhar do celular não é erro
    await navigator.share({ title: `${nome} procura um lar`, url }).catch(() => {});
    return;
  }
  await navigator.clipboard.writeText(url);
  toast.success("Link copiado.");
}

export function Compartilhar({ nome, caminho }: { nome: string; caminho: string }) {
  return (
    <Button size="lg" variant="outline" onClick={() => compartilharAnimal(nome, caminho)}>
      <ShareNetwork weight="bold" data-icon="inline-start" />
      Compartilhar
    </Button>
  );
}
