"use client";

import { collection, doc, getDoc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/firebase/client";
import { ANIMAIS_EXEMPLO, animalDeExemplo, LARES_EXEMPLO } from "@/lib/fixtures";
import type { Interessado, Voluntario } from "@/lib/tipos";
import { avisarSite, useAdmin } from "../contexto";

// Só para desenvolvimento: tudo leva `teste: true` para poder ser apagado depois.
const COLECOES = ["animais", "slugs", "lares", "interessados", "voluntarios"] as const;
export function DadosTeste() {
  const { user } = useAdmin();
  const [ocupado, setOcupado] = useState(false);

  async function gerar() {
    setOcupado(true);
    try {
      const lote = writeBatch(db);
      const larIds = LARES_EXEMPLO.map((l) => {
        const ref = doc(collection(db, "lares"));
        lote.set(ref, { ...l, teste: true });
        return ref.id;
      });

      const ids: Record<string, string> = {};
      ANIMAIS_EXEMPLO.forEach((m, n) => {
        const ref = doc(collection(db, "animais"));
        ids[m.nome] = ref.id;
        const a = animalDeExemplo(m, n, larIds, user.email!.toLowerCase());
        a.slug = `${a.slug}-teste`;
        lote.set(ref, { ...a, teste: true });
        lote.set(doc(db, "slugs", a.slug), { animalId: ref.id, teste: true });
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
      toast.success(`Dados de teste criados: ${ANIMAIS_EXEMPLO.length} animais, ${LARES_EXEMPLO.length} lares, 7 interessados e 2 voluntários.`);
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
