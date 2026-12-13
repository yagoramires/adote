"use client";

import { ShareNetwork } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function Compartilhar({ nome, caminho }: { nome: string; caminho: string }) {
  async function compartilhar() {
    const url = new URL(caminho, location.origin).toString();
    if (navigator.share) {
      // Cancelar o menu de compartilhar do celular não é erro
      await navigator.share({ title: `${nome} procura um lar`, url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado.");
  }
  return (
    <Button size="lg" variant="outline" onClick={compartilhar}>
      <ShareNetwork weight="bold" data-icon="inline-start" />
      Compartilhar
    </Button>
  );
}
