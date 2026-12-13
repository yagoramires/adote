"use client";

import { collection, doc, getDoc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/firebase/client";
import { slugify } from "@/lib/medidas";
import { animalVazio, type Animal, type Interessado, type Lar, type Voluntario } from "@/lib/tipos";
import { avisarSite, useAdmin } from "../contexto";

// Só para desenvolvimento: tudo leva `teste: true` para poder ser apagado depois.
const COLECOES = ["animais", "slugs", "lares", "interessados", "voluntarios"] as const;
const foto = (especie: string, n: number) =>
  especie === "gato" ? `https://cataas.com/cat?width=800&height=1000&n=${n}` : `https://placedog.net/800/1000?id=${n}`;

const LARES: Lar[] = [
  { nome: "Marina", whatsapp: "11900000001", cidade: "São Paulo", bairro: "Pinheiros", whatsappPublico: true },
  { nome: "Carlos", whatsapp: "11900000002", cidade: "São Paulo", bairro: "Mooca", whatsappPublico: false },
  { nome: "Juliana", whatsapp: "11900000003", cidade: "Osasco", bairro: "Centro", whatsappPublico: true },
];

type Mock = Partial<Animal> & Pick<Animal, "nome" | "especie" | "sexo" | "idade" | "porte" | "pelagem" | "status"> & { lar?: number };
const ANIMAIS: Mock[] = [
  { nome: "Thor", especie: "cao", sexo: "macho", idade: "adulto", porte: "G", pelagem: "Caramelo", status: "disponivel", lar: 0, contato: "lar", castrado: true, vacinado: true, vermifugado: true, convive: { criancas: "sim", caes: "sim", gatos: "nao_sei" }, descricao: "Resgatado numa avenida movimentada. Calmo, adora passeio e deita no pé de quem estiver por perto." },
  { nome: "Mel", especie: "cao", sexo: "femea", idade: "filhote", porte: "P", pelagem: "Preto", status: "disponivel", lar: 1, vacinado: true, convive: { criancas: "sim", caes: "sim", gatos: "sim" }, descricao: "Brincalhona e curiosa. Ainda está aprendendo a fazer xixi no lugar certo." },
  { nome: "Frajola", especie: "gato", sexo: "macho", idade: "adulto", porte: "M", pelagem: "Frajola", status: "disponivel", lar: 0, castrado: true, vacinado: true, vermifugado: true, fivFelv: true, convive: { criancas: "nao_sei", caes: "nao", gatos: "sim" }, descricao: "Independente, mas pede carinho na hora do café da manhã." },
  { nome: "Pipoca", especie: "gato", sexo: "femea", idade: "filhote", porte: "P", pelagem: "Tricolor", status: "em_conversa", lar: 2, contato: "lar", vacinado: true, descricao: "Encontrada numa caixa com os irmãos. É a mais corajosa da ninhada." },
  { nome: "Bidu", especie: "cao", sexo: "macho", idade: "idoso", porte: "M", pelagem: "Cinza", status: "disponivel", castrado: true, vacinado: true, vermifugado: true, cidade: "Guarulhos", bairro: "Vila Galvão", convive: { criancas: "sim", caes: "nao", gatos: "nao" }, descricao: "Senhorzinho tranquilo, quer um sofá e companhia. Toma remédio para o coração (barato)." },
  { nome: "Luna", especie: "gato", sexo: "femea", idade: "adulto", porte: "M", pelagem: "Branco", status: "disponivel", lar: 2, castrado: true, vacinado: true, fivFelv: true, descricao: "Tem um olho de cada cor e um ronronar que dá para ouvir da sala." },
  { nome: "Paçoca", especie: "cao", sexo: "femea", idade: "adulto", porte: "M", pelagem: "Malhado", status: "adotado", lar: 1, castrado: true, vacinado: true, vermifugado: true, descricao: "Foi adotada por uma família com quintal grande." },
  { nome: "Biscoito", especie: "cao", sexo: "macho", idade: "filhote", porte: "P", pelagem: "Marrom", status: "pausado", lar: 0, descricao: "Em tratamento de sarna, logo volta para o site." },
];

export function DadosTeste() {
  const { user } = useAdmin();
  const [ocupado, setOcupado] = useState(false);

  async function gerar() {
    setOcupado(true);
    try {
      const lote = writeBatch(db);
      const larIds = LARES.map((l) => {
        const ref = doc(collection(db, "lares"));
        lote.set(ref, { ...l, teste: true });
        return ref.id;
      });

      const ids: Record<string, string> = {};
      ANIMAIS.forEach((m, n) => {
        const ref = doc(collection(db, "animais"));
        ids[m.nome] = ref.id;
        const slug = `${slugify(m.nome)}-teste`;
        const { lar, ...resto } = m;
        const a: Animal = {
          ...animalVazio(user.email!.toLowerCase()),
          ...resto,
          slug,
          larId: lar === undefined ? null : larIds[lar],
          fotos: [0, 1].map((k) => ({ url: foto(m.especie, n * 2 + k + 1), og: foto(m.especie, n * 2 + k + 1) })),
          fotoFinalFeliz: m.status === "adotado" ? foto(m.especie, 99) : null,
        };
        lote.set(ref, { ...a, teste: true });
        lote.set(doc(db, "slugs", slug), { animalId: ref.id, teste: true });
      });

      const interessados: (Omit<Interessado, "animalId" | "anotacoes"> & { animal: string })[] = [
        { animal: "Thor", nome: "Fernanda Lima", cidade: "São Paulo", bairro: "Perdizes", whatsapp: "11900000011", email: "fernanda@example.com", mensagem: "Moro em casa com quintal e já tive cachorro grande.", status: "novo" },
        { animal: "Thor", nome: "Rafael Souza", cidade: "São Paulo", bairro: "Lapa", whatsapp: "11900000012", email: "", mensagem: "", status: "em_conversa" },
        { animal: "Frajola", nome: "Beatriz Costa", cidade: "São Paulo", bairro: "Vila Mariana", whatsapp: "11900000013", email: "bia@example.com", mensagem: "Apartamento telado, trabalho em casa.", status: "novo" },
        { animal: "Pipoca", nome: "Lucas Martins", cidade: "Osasco", bairro: "Bela Vista", whatsapp: "11900000014", email: "", mensagem: "Minha filha está apaixonada!", status: "aprovado" },
        { animal: "Paçoca", nome: "Renata Alves", cidade: "São Paulo", bairro: "Butantã", whatsapp: "11900000015", email: "renata@example.com", mensagem: "", status: "aprovado" },
        { animal: "Paçoca", nome: "Diego Rocha", cidade: "São Paulo", bairro: "Saúde", whatsapp: "11900000016", email: "diego@example.com", mensagem: "Tenho outro cachorro dócil.", status: "novo" },
        { animal: "Paçoca", nome: "Ana Paula", cidade: "Santo André", bairro: "Centro", whatsapp: "11900000017", email: "", mensagem: "", status: "em_conversa" },
      ];
      interessados.forEach(({ animal, ...i }) =>
        lote.set(doc(collection(db, "interessados")), { ...i, animalId: ids[animal], anotacoes: "", teste: true }),
      );

      const voluntarios: Voluntario[] = [
        { nome: "Patrícia Gomes", whatsapp: "11900000021", email: "patricia@example.com", cidade: "São Paulo", bairro: "Tatuapé", aceita: "ambos", portes: ["P", "M"], temOutrosAnimais: true, tempo: "meses", mensagem: "Já fui lar de 3 gatinhos.", whatsappPublico: true },
        { nome: "Marcos Dias", whatsapp: "11900000022", email: "", cidade: "São Bernardo", bairro: "Rudge Ramos", aceita: "cao", portes: ["G"], temOutrosAnimais: false, tempo: "semanas", mensagem: "", whatsappPublico: false },
      ];
      voluntarios.forEach((v) => lote.set(doc(collection(db, "voluntarios")), { ...v, teste: true }));

      // Só preenche a configuração se ainda estiver vazia
      const config = await getDoc(doc(db, "config", "site"));
      if (!config.data()?.pixChave)
        lote.set(doc(db, "config", "site"), {
          pixChave: "adote.teste@example.com",
          pixNome: "Adote Teste",
          pixCidade: "São Paulo",
          whatsappCentral: "11900000099",
          emailCentral: user.email!.toLowerCase(),
          textoDoar: "",
          textoLar: "",
        });

      await lote.commit();
      avisarSite();
      toast.success("Dados de teste criados: 8 animais, 3 lares, 7 interessados e 2 voluntários.");
    } catch (e) {
      console.error(e);
      toast.error("Não deu para criar os dados de teste.");
    } finally {
      setOcupado(false);
    }
  }

  async function apagar() {
    setOcupado(true);
    try {
      const lote = writeBatch(db);
      let n = 0;
      for (const c of COLECOES) {
        const s = await getDocs(query(collection(db, c), where("teste", "==", true)));
        s.docs.forEach((d) => lote.delete(d.ref));
        n += s.size;
      }
      await lote.commit();
      avisarSite();
      toast.success(`${n} registros de teste apagados.`);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="mt-14 rounded-2xl border-2 border-dashed border-caramelo p-6">
      <h2 className="text-2xl">Dados de teste</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Só aparece em desenvolvimento. Cria animais, lares, interessados e voluntários fictícios, com fotos de
        serviços públicos de imagens. A configuração só é preenchida se estiver vazia.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={gerar} disabled={ocupado}>
          Gerar dados de teste
        </Button>
        <Button variant="outline" onClick={apagar} disabled={ocupado}>
          Apagar dados de teste
        </Button>
      </div>
    </section>
  );
}
