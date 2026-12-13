import { Sitio } from "@/components/sitio/sitio";

// temporário: só para capturar o sítio sem a conta de serviço do Firebase
export default function Demo() {
  const nomes = ["Thor", "Mel", "Paçoca", "Nina", "Bolt", "Luna", "Fred", "Amora", "Tigre", "Mia", "Simba", "Frida"];
  const pets = nomes.map((nome, i) => ({ slug: nome.toLowerCase(), nome, especie: (i % 2 ? "gato" : "cao") as "cao" | "gato", porte: (["P", "M", "G"] as const)[i % 3], foto: null }));
  return <main className="flex-1"><Sitio pets={pets} /></main>;
}
