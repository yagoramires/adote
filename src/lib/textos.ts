import type { Especie, Idade, Porte, Sexo } from "./tipos.ts";

const ESPECIE = { cao: { macho: "Cachorro", femea: "Cachorra" }, gato: { macho: "Gato", femea: "Gata" } };
const IDADE = {
  filhote: { macho: "filhote", femea: "filhote" },
  adulto: { macho: "adulto", femea: "adulta" },
  idoso: { macho: "idoso", femea: "idosa" },
};
const PORTE = { P: "pequeno", M: "médio", G: "grande" };

/** "Gata adulta, porte médio" */
export function resumo(a: { especie: Especie; sexo: Sexo; idade: Idade; porte: Porte }) {
  return `${ESPECIE[a.especie][a.sexo]} ${IDADE[a.idade][a.sexo]}, porte ${PORTE[a.porte]}`;
}
