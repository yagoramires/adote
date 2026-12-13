"use client";

import Image from "next/image";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CartaoNoMundo } from "@/components/quintal/cartao";
import { EscolhaPelagem } from "@/components/quintal/escolha-pelagem";
import { ANIMAIS_EXEMPLO, fotoExemplo } from "@/lib/fixtures";
import { slugify } from "@/lib/medidas";
import { ESPECIES, PORTES, type Especie, type Porte } from "@/lib/tipos";

// Simulação do trecho visual do cadastro do admin: nada é salvo.
export function Playground() {
  const [nome, setNome] = useState("Thor");
  const [especie, setEspecie] = useState<Especie>("cao");
  const [porte, setPorte] = useState<Porte>("G");
  const [pelagem, setPelagem] = useState("Caramelo");
  const [foto, setFoto] = useState<string | null>(fotoExemplo("thor"));

  function usarExemplo(i: number) {
    const m = ANIMAIS_EXEMPLO[i];
    setNome(m.nome);
    setEspecie(m.especie);
    setPorte(m.porte);
    setPelagem(m.pelagem);
    setFoto(fotoExemplo(slugify(m.nome)));
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-10 px-5 py-10 md:grid-cols-[1fr_320px]">
      <div className="space-y-8">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">Playground do cadastro</h1>
          <p className="text-sm text-muted-foreground">Mesmo seletor do admin, sem login e sem salvar. Comece de um exemplo ou monte um pet.</p>
        </header>

        <section className="space-y-2">
          <p className="text-sm font-medium">Começar de um exemplo</p>
          <div className="flex flex-wrap gap-2">
            {ANIMAIS_EXEMPLO.map((m, i) => (
              <button key={m.nome} type="button" onClick={() => usarExemplo(i)}
                className="flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm hover:bg-muted">
                <Image src={fotoExemplo(slugify(m.nome))} alt="" width={28} height={35} className="size-7 rounded-full object-cover" />
                {m.nome}
              </button>
            ))}
          </div>
        </section>

        <div className="space-y-2">
          <Label htmlFor="nome">Nome</Label>
          <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <Escolha rotulo="Espécie" opcoes={ESPECIES} valor={especie} onChange={setEspecie} />
        <Escolha rotulo="Porte" opcoes={PORTES} valor={porte} onChange={setPorte} />
        <div className="space-y-2">
          <Label htmlFor="foto">Foto</Label>
          <Input id="foto" type="file" accept="image/*"
            onChange={(e) => e.target.files?.[0] && setFoto(URL.createObjectURL(e.target.files[0]))} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Pelagem e visual 3D</p>
          <EscolhaPelagem especie={especie} porte={porte} valor={pelagem} onChange={setPelagem} />
        </div>
      </div>

      <aside className="space-y-3 md:sticky md:top-10 md:self-start">
        <p className="text-sm font-medium">Como aparece no quintal</p>
        <div className="flex justify-center rounded-2xl bg-[#b3def4] p-6">
          <CartaoNoMundo key={foto ?? ""} pet={{ slug: slugify(nome) || "pet", nome: nome || "Sem nome", foto }} oculto={false} abrir={() => {}} />
        </div>
        <p className="text-xs text-muted-foreground">Pelagem gravada: “{pelagem}”. É ela que pinta o pet no cercadinho.</p>
      </aside>
    </main>
  );
}

function Escolha<T extends string>({ rotulo, opcoes, valor, onChange }: {
  rotulo: string; opcoes: Record<T, string>; valor: T; onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{rotulo}</p>
      <ToggleGroup variant="outline" aria-label={rotulo} value={[valor]} onValueChange={(v) => v[0] && onChange(v[0] as T)}>
        {(Object.entries(opcoes) as [T, string][]).map(([v, r]) => (
          <ToggleGroupItem key={v} value={v}>{r}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
