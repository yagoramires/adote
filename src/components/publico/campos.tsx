import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HONEYPOT } from "@/lib/validacao";

export function Campo({ id, rotulo, ...props }: { id: string; rotulo: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input id={id} name={id} {...props} />
    </div>
  );
}

/** Campo escondido de pessoas (e de leitores de tela); robôs costumam preencher. */
export function Armadilha() {
  return (
    <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
      <label>
        Não preencha
        <input name={HONEYPOT} tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

export function Aceite() {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name="aceite" required className="mt-1 size-4 accent-folha" />
      <span>
        Aceito que meus dados sejam usados só para combinar a adoção ou o lar temporário. Eles são apagados quando o
        contato termina ou, no máximo, em 6 meses.
      </span>
    </label>
  );
}
