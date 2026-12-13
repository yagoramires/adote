"use client";

import { Copy } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopiarPix({ codigo, rotulo }: { codigo: string; rotulo: string }) {
  return (
    <Button
      size="lg"
      onClick={() => navigator.clipboard.writeText(codigo).then(() => toast.success("Copiado. Cole no app do seu banco."))}
    >
      <Copy weight="bold" data-icon="inline-start" />
      {rotulo}
    </Button>
  );
}
