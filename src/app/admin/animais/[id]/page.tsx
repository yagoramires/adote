"use client";

import { ArrowLeft, Camera, Star, X } from "@phosphor-icons/react";
import { collection, doc, getDoc, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EscolhaPelagem } from "@/components/quintal/escolha-pelagem";
import { db } from "@/lib/firebase/client";
import { apagarArquivos, enviarFoto, enviarFotoSimples, mensagemErroFoto } from "@/lib/fotos";
import { slugify } from "@/lib/medidas";
import {
  animalVazio,
  CONVIVIOS,
  ESPECIES,
  IDADES,
  MAX_FOTOS,
  PORTES,
  RACAS_SUGERIDAS,
  SEXOS,
  STATUS,
  type Animal,
  type Lar,
} from "@/lib/tipos";
import { avisarSite, useAdmin, useColecao } from "../../contexto";

const SEM_LAR = "__sem_lar__";

export default function AnimalPage() {
  const { id: param } = useParams<{ id: string }>();
  const novo = param === "novo";
  // Id gerado já na abertura para as fotos terem onde morar antes do primeiro salvamento
  const id = useMemo(() => (novo ? doc(collection(db, "animais")).id : param), [novo, param]);
  const { user } = useAdmin();
  const router = useRouter();
  const admins = useColecao<{ nome?: string }>("admins") ?? [];
  const lares = useColecao<Lar>("lares") ?? [];

  const [a, setA] = useState<Animal | null>(novo ? animalVazio(user.email!.toLowerCase()) : null);
  const [enviando, setEnviando] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const removidas = useRef<string[]>([]);
  // Sem o plano Blaze não existe Storage: aí as fotos entram por link
  const [modoFoto, setModoFoto] = useState<"arquivo" | "link">("arquivo");
  const [link, setLink] = useState("");

  useEffect(() => {
    if (novo) return;
    getDoc(doc(db, "animais", id)).then((s) => {
      if (s.exists()) setA({ ...animalVazio(""), ...(s.data() as Animal) });
      else {
        toast.error("Esse animal não existe mais.");
        router.replace("/admin");
      }
    });
  }, [id, novo, router]);

  if (!a) return <p className="text-muted-foreground">Carregando…</p>;

  const set = <K extends keyof Animal>(k: K, v: Animal[K]) => setA((x) => (x ? { ...x, [k]: v } : x));
  const lar = lares.find((l) => l.id === a.larId);
  const larPodeSerContato = !!lar?.whatsappPublico;

  async function adicionarFotos(arquivos: FileList | null) {
    if (!arquivos) return;
    const lista = [...arquivos].slice(0, MAX_FOTOS - a!.fotos.length);
    setEnviando((n) => n + lista.length);
    for (const arq of lista) {
      try {
        const f = await enviarFoto(id, arq);
        setA((x) => (x ? { ...x, fotos: [...x.fotos, f] } : x));
      } catch (e) {
        toast.error(mensagemErroFoto(e));
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  }

  async function trocarFinalFeliz(arquivo: File | undefined) {
    if (!arquivo) return;
    setEnviando((n) => n + 1);
    try {
      const url = await enviarFotoSimples(id, arquivo);
      if (a!.fotoFinalFeliz) removidas.current.push(a!.fotoFinalFeliz);
      set("fotoFinalFeliz", url);
    } catch (e) {
      toast.error(mensagemErroFoto(e));
    } finally {
      setEnviando((n) => n - 1);
    }
  }

  function adicionarLink() {
    const url = linkDeImagem(link);
    if (!url) return void toast.error("Cole o link da imagem, começando com https://");
    set("fotos", [...a!.fotos, { url, og: url }]);
    setLink("");
  }

  function removerFoto(i: number) {
    const f = a!.fotos[i];
    removidas.current.push(f.url, f.og);
    set("fotos", a!.fotos.filter((_, j) => j !== i));
  }

  function tornarCapa(i: number) {
    const fotos = [...a!.fotos];
    const [f] = fotos.splice(i, 1);
    set("fotos", [f, ...fotos]);
  }

  async function salvar() {
    const dados: Animal = {
      ...a!,
      nome: a!.nome.trim(),
      raca: a!.raca.trim() || "SRD",
      // Sem lar com WhatsApp público, o contato volta para o responsável
      contato: a!.contato === "lar" && larPodeSerContato ? "lar" : "responsavel",
      fivFelv: a!.especie === "gato" && a!.fivFelv,
      cidade: lar ? "" : a!.cidade.trim(),
      bairro: lar ? "" : a!.bairro.trim(),
      fotoFinalFeliz: a!.fotoFinalFeliz?.trim() || null,
    };
    if (!dados.nome) return void toast.error("Dê um nome ao animal.");
    if (dados.fotoFinalFeliz && !linkDeImagem(dados.fotoFinalFeliz))
      return void toast.error("O link da foto no novo lar precisa começar com https://");
    if (!lar && (!dados.cidade || !dados.bairro))
      return void toast.error("Sem lar escolhido, preencha a cidade e o bairro onde o animal está.");
    if (dados.status !== "pausado" && dados.fotos.length === 0)
      return void toast.error("Para aparecer no site, o animal precisa de pelo menos uma foto. Deixe como pausado.");

    setSalvando(true);
    try {
      if (novo) {
        const base = slugify(dados.nome) || "bicho";
        await runTransaction(db, async (tx) => {
          // O slug é definido uma vez e nunca muda, para não quebrar links compartilhados
          for (let n = 1; ; n++) {
            const slug = n === 1 ? base : `${base}-${n}`;
            const ref = doc(db, "slugs", slug);
            if ((await tx.get(ref)).exists()) continue;
            tx.set(ref, { animalId: id });
            tx.set(doc(db, "animais", id), { ...dados, slug, criadoEm: serverTimestamp() });
            return;
          }
        });
      } else {
        await updateDoc(doc(db, "animais", id), dados); // dados.slug é o original carregado
      }
      avisarSite();
      await apagarArquivos(removidas.current).catch(() => {});
      toast.success(novo ? `${dados.nome} cadastrado.` : "Alterações salvas.");
      router.push("/admin");
    } catch (e) {
      console.error(e);
      toast.error("Não deu para salvar. Confira a conexão e tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="max-w-2xl pb-24">
      <Link href="/admin" className="inline-flex items-center gap-2 font-semibold text-muted-foreground hover:text-folha-escura">
        <ArrowLeft /> Animais
      </Link>
      <h1 className="mt-4 text-5xl">{novo ? "Novo animal" : a.nome || "Sem nome"}</h1>

      <Bloco titulo="Quem é">
        <Campo id="nome" rotulo="Nome">
          <Input id="nome" value={a.nome} onChange={(e) => set("nome", e.target.value)} />
        </Campo>
        <Escolha rotulo="Espécie" opcoes={ESPECIES} valor={a.especie} onChange={(v) => set("especie", v)} />
        <Campo id="raca" rotulo="Raça">
          <Input id="raca" list="racas" value={a.raca} onChange={(e) => set("raca", e.target.value)} />
          <datalist id="racas">
            {RACAS_SUGERIDAS[a.especie].map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Campo>
        <Escolha rotulo="Sexo" opcoes={SEXOS} valor={a.sexo} onChange={(v) => set("sexo", v)} />
        <Escolha rotulo="Idade" opcoes={IDADES} valor={a.idade} onChange={(v) => set("idade", v)} />
        <Escolha rotulo="Porte" opcoes={PORTES} valor={a.porte} onChange={(v) => set("porte", v)} />
        <Campo id="pelagem" rotulo="Pelagem e visual 3D">
          <EscolhaPelagem especie={a.especie} porte={a.porte} valor={a.pelagem} onChange={(v) => set("pelagem", v)} />
        </Campo>
      </Bloco>

      <Bloco titulo="Saúde">
        <Interruptor rotulo="Castrado" valor={a.castrado} onChange={(v) => set("castrado", v)} />
        <Interruptor rotulo="Vacinado" valor={a.vacinado} onChange={(v) => set("vacinado", v)} />
        <Interruptor rotulo="Vermifugado" valor={a.vermifugado} onChange={(v) => set("vermifugado", v)} />
        {a.especie === "gato" && (
          <Interruptor rotulo="Testado para FIV/FeLV" valor={a.fivFelv} onChange={(v) => set("fivFelv", v)} />
        )}
      </Bloco>

      <Bloco titulo="Convive bem com">
        {(["criancas", "caes", "gatos"] as const).map((k) => (
          <Escolha
            key={k}
            rotulo={{ criancas: "Crianças", caes: "Cães", gatos: "Gatos" }[k]}
            opcoes={CONVIVIOS}
            valor={a.convive[k]}
            onChange={(v) => set("convive", { ...a.convive, [k]: v })}
          />
        ))}
      </Bloco>

      <Bloco titulo="Sobre">
        <Campo id="descricao" rotulo="Como ele é, do que gosta, a história do resgate">
          <Textarea id="descricao" value={a.descricao} onChange={(e) => set("descricao", e.target.value)} />
        </Campo>
      </Bloco>

      <Bloco titulo="Fotos">
        <p className="-mt-2 text-sm text-muted-foreground">
          Até {MAX_FOTOS}. A primeira é a capa e vira a prévia quando o link for compartilhado.
        </p>
        <Escolha
          rotulo="Como adicionar"
          opcoes={{ arquivo: "Enviar arquivo", link: "Colar link" }}
          valor={modoFoto}
          onChange={setModoFoto}
        />
        <ul className="grid grid-cols-3 gap-3">
          {a.fotos.map((f, i) => (
            <li key={f.url} className="group relative aspect-square overflow-hidden rounded-xl bg-menta">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload */}
              <img src={f.url} alt={`Foto ${i + 1} de ${a.nome}`} className="size-full object-cover" />
              {i === 0 && (
                <span className="absolute bottom-2 left-2 rounded-full bg-caramelo px-2 py-0.5 text-sm font-semibold">Capa</span>
              )}
              <div className="absolute top-2 right-2 flex gap-1">
                {i > 0 && (
                  <Button size="icon-sm" variant="secondary" aria-label="Usar como capa" onClick={() => tornarCapa(i)}>
                    <Star weight="fill" />
                  </Button>
                )}
                <Button size="icon-sm" variant="secondary" aria-label="Remover foto" onClick={() => removerFoto(i)}>
                  <X weight="bold" />
                </Button>
              </div>
            </li>
          ))}
          {a.fotos.length < MAX_FOTOS && modoFoto === "arquivo" && (
            <li>
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input text-center text-sm font-semibold text-muted-foreground transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-folha hover:text-folha-escura">
                <Camera weight="duotone" className="size-8" />
                {enviando > 0 ? "Enviando…" : "Adicionar fotos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    adicionarFotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </li>
          )}
        </ul>
        {a.fotos.length < MAX_FOTOS && modoFoto === "link" && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              adicionarLink();
            }}
          >
            <Input
              type="url"
              aria-label="Link da foto"
              placeholder="https://…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
            <Button type="submit" variant="outline">
              Adicionar
            </Button>
          </form>
        )}
      </Bloco>

      <Bloco titulo="Onde está e quem atende">
        <Campo id="lar" rotulo="Lar temporário">
          <Select
            value={a.larId ?? SEM_LAR}
            onValueChange={(v) => set("larId", v === SEM_LAR || !v ? null : v)}
            items={{ [SEM_LAR]: "Sem lar no momento", ...Object.fromEntries(lares.map((l) => [l.id, l.nome])) }}
          >
            <SelectTrigger id="lar">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_LAR}>Sem lar no momento</SelectItem>
              {lares.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.nome}, {l.bairro}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        {lar ? (
          <p className="-mt-2 text-sm text-muted-foreground">
            No site aparece {lar.bairro}, {lar.cidade}.
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo id="cidade" rotulo="Cidade">
              <Input id="cidade" value={a.cidade} onChange={(e) => set("cidade", e.target.value)} />
            </Campo>
            <Campo id="bairro" rotulo="Bairro">
              <Input id="bairro" value={a.bairro} onChange={(e) => set("bairro", e.target.value)} />
            </Campo>
          </div>
        )}
        <Campo id="responsavel" rotulo="Admin responsável">
          <Select
            value={a.responsavelEmail}
            onValueChange={(v) => v && set("responsavelEmail", v)}
            items={Object.fromEntries(admins.map((ad) => [ad.id, ad.nome ?? ad.id]))}
          >
            <SelectTrigger id="responsavel">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {admins.map((ad) => (
                <SelectItem key={ad.id} value={ad.id}>
                  {ad.nome ?? ad.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Escolha
          rotulo="Quem atende no WhatsApp"
          opcoes={{ responsavel: "O responsável", lar: "O lar temporário" }}
          valor={a.contato === "lar" && larPodeSerContato ? "lar" : "responsavel"}
          desabilitadas={larPodeSerContato ? [] : ["lar"]}
          onChange={(v) => set("contato", v)}
        />
        {!larPodeSerContato && (
          <p className="-mt-2 text-sm text-muted-foreground">
            O lar só pode ser o contato se a pessoa aceitou mostrar o WhatsApp no site.
          </p>
        )}
      </Bloco>

      <Bloco titulo="Situação">
        <Escolha rotulo="Status" opcoes={STATUS} valor={a.status} onChange={(v) => set("status", v)} />
        <p className="-mt-2 text-sm text-muted-foreground">Pausado não aparece no site.</p>
        {a.status === "adotado" && (
          <Campo id="final-feliz" rotulo="Foto no novo lar (opcional)">
            <div className="flex items-center gap-4">
              {a.fotoFinalFeliz && (
                // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
                <img src={a.fotoFinalFeliz} alt={`${a.nome} no novo lar`} className="size-24 rounded-xl object-cover" />
              )}
              {modoFoto === "link" ? (
                <Input
                  id="final-feliz"
                  type="url"
                  placeholder="https://…"
                  value={a.fotoFinalFeliz ?? ""}
                  onChange={(e) => set("fotoFinalFeliz", e.target.value)}
                />
              ) : (
                <Input
                  id="final-feliz"
                  type="file"
                  accept="image/*"
                  className="pt-2.5"
                  onChange={(e) => trocarFinalFeliz(e.target.files?.[0])}
                />
              )}
            </div>
          </Campo>
        )}
      </Bloco>

      <div className="sticky bottom-4 mt-10 flex gap-3 rounded-full bg-card/90 p-2 shadow-[0_8px_30px_-12px_rgb(31_77_56/0.35)] ring-1 ring-border backdrop-blur">
        <Button size="lg" onClick={salvar} disabled={salvando || enviando > 0}>
          {salvando ? "Salvando…" : enviando > 0 ? "Esperando as fotos…" : novo ? "Cadastrar animal" : "Salvar alterações"}
        </Button>
        <Link href="/admin" className="self-center px-4 font-semibold text-muted-foreground hover:text-folha-escura">
          Cancelar
        </Link>
      </div>
    </div>
  );
}

/** Link de imagem colado à mão: só http(s), para não gravar `javascript:` e afins. */
function linkDeImagem(texto: string) {
  try {
    const u = new URL(texto.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 space-y-5">
      <h2 className="text-2xl">{titulo}</h2>
      {children}
    </section>
  );
}

function Campo({ id, rotulo, children }: { id: string; rotulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}

function Escolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  onChange,
  desabilitadas = [],
}: {
  rotulo: string;
  opcoes: Record<T, string>;
  valor: T;
  onChange: (v: T) => void;
  desabilitadas?: T[];
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{rotulo}</p>
      <ToggleGroup variant="outline" aria-label={rotulo} value={[valor]} onValueChange={(v) => v[0] && onChange(v[0] as T)}>
        {(Object.entries(opcoes) as [T, string][]).map(([v, r]) => (
          <ToggleGroupItem key={v} value={v} disabled={desabilitadas.includes(v)}>
            {r}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function Interruptor({ rotulo, valor, onChange }: { rotulo: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-3">
      <Switch checked={valor} onCheckedChange={onChange} />
      {rotulo}
    </label>
  );
}
