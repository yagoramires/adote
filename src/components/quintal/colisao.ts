import { ARVORES, LOTES, ROCHAS } from "./distribuicao.ts";
import { medidasPet } from "./escala.ts";
import { andavel } from "./terreno.ts";
import { OBSTACULOS } from "./vila.ts";

export type Posicao = { x: number; z: number };
export type Disco = Posicao & { raio: number };
type Pet = Posicao & { especie: "cao" | "gato"; porte: "P" | "M" | "G"; giro: number };

// Alcance do focinho a partir do centro dos dois avatares de porte médio.
export const RAIO_AVATAR = { cao: 0.55, gato: 0.28 };

// Raio perto do chão dividido pela altura de cada CommonTree. A copa não bloqueia o passeio.
const TRONCOS = [0.076, 0.073, 0.058, 0.069];

export function fatorRaio(nome: string) {
  const arvore = ARVORES.indexOf(nome);
  if (arvore >= 0) return TRONCOS[arvore];
  return ROCHAS.includes(nome) ? 0.53 : 0;
}

export function obstaculosFixos(): Disco[] {
  const lista: Disco[] = [...OBSTACULOS];
  for (const [nome, pontos] of LOTES) {
    const fator = fatorRaio(nome);
    if (!fator) continue;
    for (const { x, z, tamanho } of pontos) lista.push({ x, z, raio: tamanho * fator });
  }
  return lista;
}

// Os três discos se movem com o pet. O visitante pode cruzar uma vaga vazia.
export function corpoPet(pet: Pet) {
  const { altura } = medidasPet(pet.especie, pet.porte);
  const raio = altura * (pet.especie === "cao" ? 0.33 : 0.23);
  const discos = [-0.4, 0, 0.46].map(parte => ({ x: 0, z: 0, raio, offset: parte * altura }));
  function atualizar({ x, z, giro }: Posicao & { giro: number }) {
    for (const d of discos) {
      d.x = x + Math.sin(giro) * d.offset;
      d.z = z + Math.cos(giro) * d.offset;
    }
  }
  atualizar(pet);
  return { discos, centro: discos[1], atualizar };
}

// Primeiro impacto ao longo do segmento inteiro, inclusive em quadros demorados.
function impacto(p: Posicao, dx: number, dz: number, raio: number, objetos: Disco[]) {
  const comprimento2 = dx * dx + dz * dz;
  let t = 1, objeto: Disco | undefined;
  for (const o of objetos) {
    const x = p.x - o.x, z = p.z - o.z;
    const rumo = -(x * dx + z * dz);
    if (rumo <= 1e-10) continue;
    const distancia2 = x * x + z * z - (o.raio + raio) ** 2;
    const discriminante = rumo * rumo - comprimento2 * distancia2;
    if (discriminante <= 0) continue;
    const entrada = Math.max(0, (rumo - Math.sqrt(discriminante)) / comprimento2);
    if (entrada < t) {
      t = entrada;
      objeto = o;
    }
  }
  return { t, objeto };
}

export function mover(origem: Posicao, dx: number, dz: number, raio: number, objetos: Disco[]) {
  const p = { x: origem.x, z: origem.z };
  for (let i = 0; i < 3 && dx * dx + dz * dz > 1e-12; i++) {
    const { t, objeto } = impacto(p, dx, dz, raio, objetos);
    const x = p.x + dx * t, z = p.z + dz * t;
    if (!andavel(x, z)) break;
    p.x = x;
    p.z = z;
    if (!objeto) break;
    // Deslize pela tangente e teste novamente, inclusive entre duas rochas.
    const nx = x - objeto.x, nz = z - objeto.z;
    // Uma batida quase de frente não deve virar uma caminhada lateral
    // por causa de milímetros de diferença entre o clique e o centro.
    const tangente = dx * nz - dz * nx;
    if (tangente ** 2 < 0.01 * (dx * dx + dz * dz) * (nx * nx + nz * nz)) break;
    const normal = (dx * nx + dz * nz) / (nx * nx + nz * nz);
    dx = (dx - normal * nx) * (1 - t);
    dz = (dz - normal * nz) * (1 - t);
  }
  return p;
}

function livre(a: Posicao, b: Posicao, raio: number, objetos: Disco[]) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (impacto(a, dx, dz, raio, objetos).objeto) return false;
  const n = Math.ceil(Math.hypot(dx, dz) / 0.35);
  for (let i = 1; i <= n; i++) {
    if (!andavel(a.x + dx * i / n, a.z + dz * i / n)) return false;
  }
  return true;
}

type Passo = Posicao & { custo: number; estimativa: number; anterior?: Passo };

// Busca A* apenas ao clicar atrás de um obstáculo. Corte os cantos quando
// o segmento for livre para o corpo inteiro, preservando o movimento contínuo.
export function rota(origem: Posicao, alvo: Posicao, raio: number, objetos: Disco[]): Posicao[] {
  const fim = { x: alvo.x, z: alvo.z };
  for (const o of objetos) {
    if (Math.hypot(fim.x - o.x, fim.z - o.z) >= raio + o.raio) continue;
    const ang = Math.atan2(origem.x - o.x, origem.z - o.z);
    fim.x = o.x + Math.sin(ang) * (raio + o.raio + 0.03);
    fim.z = o.z + Math.cos(ang) * (raio + o.raio + 0.03);
  }
  if (livre(origem, fim, raio, objetos)) return [fim];
  if (!andavel(fim.x, fim.z)) return [];

  const fila: Passo[] = [{ x: origem.x, z: origem.z, custo: 0, estimativa: 0 }];
  const visitados = new Set<number>();
  const passo = 0.4;
  while (fila.length && visitados.size < 2400) {
    const atual = fila.pop()!;
    const chave = Math.round((atual.z - origem.z) / passo) * 1000 + Math.round((atual.x - origem.x) / passo);
    if (visitados.has(chave)) continue;
    visitados.add(chave);
    if (livre(atual, fim, raio, objetos)) {
      const pontos: Posicao[] = [fim];
      let p: Passo = atual;
      while (p.anterior) {
        if (!livre(p.anterior, pontos[0], raio, objetos)) pontos.unshift({ x: p.x, z: p.z });
        p = p.anterior;
      }
      return pontos;
    }
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        if (visitados.has(chave + i + 1000 * j)) continue;
        const x = atual.x + i * passo, z = atual.z + j * passo;
        if (!livre(atual, { x, z }, raio, objetos)) continue;
        const custo = atual.custo + Math.hypot(i, j) * passo;
        const estimativa = custo + Math.hypot(fim.x - x, fim.z - z);
        let k = fila.length;
        while (k && fila[k - 1].estimativa < estimativa) k--;
        fila.splice(k, 0, { x, z, custo, estimativa, anterior: atual });
      }
    }
  }
  return [];
}
