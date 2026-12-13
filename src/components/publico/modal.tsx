"use client";

import { X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/** Card por cima da lista; fechar = voltar no histórico, então o "voltar" do celular também fecha. */
export function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={() => router.back()}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto max-h-[92dvh] w-[min(64rem,94vw)] overflow-y-auto rounded-[2rem] bg-card p-6 text-foreground shadow-2xl backdrop:bg-folha-escura/40 backdrop:backdrop-blur-sm sm:p-10"
    >
      <Button
        variant="secondary"
        size="icon"
        aria-label="Fechar"
        className="sticky top-0 float-right z-10"
        onClick={() => ref.current?.close()}
      >
        <X weight="bold" />
      </Button>
      {children}
    </dialog>
  );
}
