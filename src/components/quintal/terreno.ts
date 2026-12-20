import { Quaternion, Vector3 } from "three";

// Relevo do quintal: uma ilha com morro, praia e mar em volta. Mesma função para a malha, a grama e o chão do pet.
// A escala reduz as distâncias na ilha. Construções, pets e trilhas continuam em metros.
export const ESCALA_ILHA = 0.6;
export const RAIO = 70 * ESCALA_ILHA;
export const CERCADO = { lado: 11, fundo: -4, frente: 10, portao: 3 };
export const CELEIRO = { x: 0, z: -9, altura: 8.65 };
export const CASAS = {
  pedra: { x: -11, z: -17.5, giro: 0.32, y: 4.25, largura: 4, fundo: 4, porta: -1 },
  sobrado: { x: -19, z: -12.5, giro: 0.55, y: 4.4, largura: 4, fundo: 6, porta: 1 },
  varanda: { x: 19, z: -11.5, giro: -0.65, y: 1.8, largura: 6, fundo: 6, porta: 0 },
} as const;

export const INICIOS = {
  vale: [0, 4],
  // Começo da trilha principal, ao lado da guia que recebe o visitante.
  trilha: [0.7, 17.6],
  praia: [4 * ESCALA_ILHA, -41 * ESCALA_ILHA],
  mirante: [-26 * ESCALA_ILHA, -36.3 * ESCALA_ILHA],
} as const;

// A guia fica entre as duas rochas e a trilha, virada para quem chega.
export const GUIA = { x: -1.25, z: 16.1, giro: Math.atan2(0.7 + 1.25, 17.6 - 16.1) };

const xMoinho = 21 * ESCALA_ILHA, zMoinho = -34 * ESCALA_ILHA;
export const MOINHO = {
  x: xMoinho, z: zMoinho, raio: 1.95, altura: 10.5, cota: 5.4,
  giro: Math.atan2(-xMoinho, INICIOS.vale[1] - zMoinho),
};

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function ruido(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function altura(x: number, z: number) {
  const u = x / ESCALA_ILHA, v = z / ESCALA_ILHA;
  const r = Math.hypot(x, z * 1.15) / RAIO + (ruido(u * 0.05, v * 0.05) - 0.5) * 0.25;
  const ilha = 1 - suave(0.6, 1.05, r);
  const distancia = Math.hypot(x - MOINHO.x, z - MOINHO.z);
  const morro = Math.exp(-((u + 30) ** 2 + (v + 32) ** 2) / 400) * 9;
  const ondas = (ruido(u * 0.08, v * 0.08) - 0.5) * 2.4 + (ruido(u * 0.25, v * 0.25) - 0.5) * 0.5;
  const terreno = (ilha * (2.2 + ondas + morro) - (1 - ilha) * 4) * ESCALA_ILHA;
  // Terreiro plano contínuo para o curral, o celeiro e os anexos.
  const borda = Math.max(Math.abs(x) - 12, z - 11, -10.9 - z);
  const terreiro = 1.95;
  let y = terreiro + (terreno - terreiro) * suave(0, 3, borda);
  // Uma subida comum desde o portão esquerdo evita o barranco entre as duas casas.
  if (x < -6 && z < 2) {
    const subida = suave(0, 10.8, Math.hypot(x + CERCADO.lado, z + 1));
    const rua = terreiro + (CASAS.sobrado.y - terreiro) * subida;
    const fundo = suave(4, 12, -z);
    const faixa = suave(11.5 - 5.4 * fundo, 13.2 - 3.7 * fundo, -x)
      * suave(0, 3, 2 - z) * (1 - suave(17, 22, -x)) * (1 - suave(14, 18, -z));
    y += (rua - y) * faixa;
  }
  // Acesso à varanda pelo lado direito do terreiro.
  if (x > 11 && z < 1) {
    const acesso = suave(11, 14, x) * (1 - suave(16, 20, x)) * suave(-10, -7, z) * (1 - suave(-2, 1, z));
    y += (CASAS.varanda.y - y) * acesso;
  }
  // Alongue a encosta voltada para a trilha. Do outro lado, volte ao
  // relevo da ilha antes de alcançar a areia.
  if (distancia < 13) {
    const cume = MOINHO.raio + 0.65;
    const t = Math.max(0, Math.min(1, (distancia - cume) / 10));
    const subida = MOINHO.cota + (terreiro - MOINHO.cota) * (0.6 * t + 0.4 * suave(0, 1, t));
    const frente = suave(0, 5, z - MOINHO.z) * (1 - suave(0, 4, x - MOINHO.x));
    y += (MOINHO.cota - y) * (1 - suave(cume, 10.3, distancia));
    y += (subida - y) * frente * (1 - suave(10.5, 13, distancia));
  }
  // Patamares no fundo do vale. Inclua o alpendre e o puxado da carroça.
  for (const lote of LOTES_CASAS) {
    const dx = x - lote.x, dz = z - lote.z;
    const u = dx * lote.c - dz * lote.s;
    const v = dx * lote.s + dz * lote.c;
    const d = Math.max(lote.esquerda - u, u - lote.direita, lote.tras - v, v - lote.frente);
    y = lote.y + (y - lote.y) * suave(0, 2, d);
    // A subida do moinho começa ao lado da varanda. A rampa acompanha
    // a fachada e se funde à encosta antes da curva na direção das pás.
    if (lote.varanda && u < -3) {
      const faixa = suave(0, 3.8, v) * (1 - suave(5.8, 7, v)) * (1 - suave(6.5, 10, -u));
      const rampa = lote.y + 0.32 * Math.max(0, -u - 3.5);
      y += (rampa - y) * faixa;
    }
  }
  // O patamar do celeiro tem prioridade sobre a encosta da casa de pedra.
  const galpao = Math.max(Math.abs(x - CELEIRO.x) - 5.9, Math.abs(z - CELEIRO.z) - 6.1);
  return terreiro + (y - terreiro) * suave(0, 1.7, galpao);
}

const LOTES_CASAS = Object.values(CASAS).map(casa => ({
  ...casa, c: Math.cos(casa.giro), s: Math.sin(casa.giro),
  varanda: casa === CASAS.varanda,
  esquerda: casa === CASAS.sobrado ? -6.1 : -casa.largura / 2 - 0.8,
  direita: casa.largura / 2 + 0.8,
  tras: -casa.fundo / 2 - 0.8,
  frente: casa.fundo / 2 + (casa === CASAS.sobrado ? 0.8 : 2.8),
}));

export const AREIA = 0.9; // abaixo disso é praia; abaixo de 0,3 o pet não anda
export const andavel = (x: number, z: number) => piso(x, z) > 0.3;

// Um único grupo para cães e gatos. Primeiro as vagas à vista na chegada,
// depois as laterais e o fundo, sempre com uma passagem central.
export function vagasDoCercado(total: number) {
  const vagas: [number, number, number][] = [];
  function par(x: number, z: number) {
    for (const lado of [1, -1]) {
      if (vagas.length === total) return;
      vagas.push([x * lado, z, Math.atan2(-x * lado, INICIOS.vale[1] - z)]);
    }
  }
  for (const [x, z] of [[1.7, 0.9], [4.4, 1.45], [3.25, -1.55], [7.1, 0.65], [6.1, -1.9], [8.8, -1.75]]) par(x, z);
  // A segunda fileira fica longe dos galinheiros nas cercas laterais.
  for (const z of [4.15, 7.55]) for (const x of [3.7, 6.2]) par(x, z);
  if (vagas.length < total) {
    // Para grupos maiores, redistribua os dois lados em vez de omitir pets.
    vagas.length = 0;
    const colunas = Math.ceil(Math.sqrt(total * 0.4));
    const linhas = Math.ceil(total / (2 * colunas));
    for (let j = 0; j < linhas; j++) {
      for (let i = 0; i < colunas; i++) par(2.2 + 4.6 * i / (colunas - 1), -1.8 + 9.6 * j / (linhas - 1));
    }
  }
  return vagas;
}

// Com pets de verdade no cercado, os figurantes passeiam fora dele, perto da chegada,
// virados para a trilha. Pontos com ao menos 2,5 m livres de árvores e rochas.
export const LONGE_DO_CERCADO = ([[-7, 13.5], [6.5, 14.5], [15.5, 7.5]] as const).map(
  ([x, z]) => [x, z, Math.atan2(INICIOS.trilha[0] - x, INICIOS.trilha[1] - z)] as const,
);

export function pontoDeEncontro(x: number, z: number, giro: number) {
  return [x + Math.sin(giro) * 1.4, z + Math.cos(giro) * 1.4] as const;
}

type Trilha = {
  pontos: [number, number][];
  passoInicial?: number;
  entrada?: boolean;
  alternarQuadradas?: boolean;
};

// O último trecho segue a normal da fachada, inclusive entre os guarda-corpos.
function acesso(predio: typeof CASAS[keyof typeof CASAS] | typeof MOINHO, recuo: number): [number, number][] {
  const c = Math.cos(predio.giro), s = Math.sin(predio.giro);
  const porta = "porta" in predio ? predio.porta : 0;
  const frente = "fundo" in predio ? predio.fundo / 2 : predio.raio;
  return [frente + recuo, frente].map(z => [predio.x + c * porta + s * z, predio.z - s * porta + c * z]);
}

// Galinheiros encostados na cerca direita do cercado, com a porta para dentro.
export const GALINHEIROS = [
  { x: 9.4, z: 3.9, giro: -Math.PI / 2 - 0.06 },
  { x: 9.4, z: 7.1, giro: -Math.PI / 2 + 0.1 },
] as const;

// Casas, galinheiros e o moinho levam a páginas do site: o card aparece na
// parede ao lado da porta quando o avatar chega a ela.
function link<const T>(predio: { x: number; z: number; giro: number }, frente: number, porta: number, lado: number, dados: T) {
  const c = Math.cos(predio.giro), s = Math.sin(predio.giro);
  const em = (u: number, v: number) => [predio.x + c * u + s * v, predio.z - s * u + c * v] as const;
  const [x, z] = em(porta, frente);
  return { ...dados, x, z, cartao: em(porta + lado, frente + 0.25) };
}
const casa = (c: typeof CASAS[keyof typeof CASAS]) => [c, c.fundo / 2, c.porta, c.porta > 0 ? -1.7 : 1.7] as const;

export const PORTAS = [
  link(...casa(CASAS.pedra), { titulo: "Doações", chamada: "Ajudar o abrigo", href: "/doar", foto: "/exemplos/pretinho.webp", foco: "40%" }),
  link(...casa(CASAS.sobrado), { titulo: "Lar temporário", chamada: "Acolher um pet", href: "/lar-temporario", foto: "/exemplos/pacoca-lar.webp", foco: "50%" }),
  link(...casa(CASAS.varanda), { titulo: "Catálogo", chamada: "Ver todos os pets", href: "/", foto: "/exemplos/frajola.webp", foco: "50%" }),
  link(MOINHO, MOINHO.raio, 0, 2.2, { titulo: "Finais felizes", chamada: "Quem já foi adotado", href: "/finais-felizes", foto: "/exemplos/thor.webp", foco: "12%" }),
  link(GALINHEIROS[0], 1.08, 0, -1.6, { titulo: "Gatos", chamada: "Ver os gatos", href: "/?especie=gato#pets", foto: "/exemplos/mingau.webp", foco: "50%" }),
  link(GALINHEIROS[1], 1.08, 0, 1.6, { titulo: "Cães", chamada: "Ver os cães", href: "/?especie=cao#pets", foto: "/exemplos/biscoito.webp", foco: "30%" }),
] as const;

// A trilha se divide entre as fileiras de pets, antes de chegar ao celeiro.
const bifurcacao: [number, number] = [0, 0.5];

function saidaLateral(lado: -1 | 1): [number, number][] {
  return [
    bifurcacao, [lado, -0.15], [1.8 * lado, -0.42], [4.7 * lado, -0.15],
    [7.35 * lado, -0.54], [8.7 * lado, -0.46], [(CERCADO.lado - 0.65) * lado, -1], [CERCADO.lado * lado, -1],
  ];
}

const largoCasas: [number, number] = [-14.5, -7.15];
const largoVaranda: [number, number] = [13.4, -5.32];

export const TRILHAS: Trilha[] = [
  { pontos: [[0, 18], [0.35, 14], [0, CERCADO.frente], [0.15, 6], [0, 1], bifurcacao], passoInicial: 0.5 },
  { pontos: [...saidaLateral(-1), [-13.8, -3], largoCasas] },
  { pontos: [...saidaLateral(1), [13.4, -3], largoVaranda], alternarQuadradas: true },
  { entrada: true, pontos: [largoCasas, ...acesso(CASAS.sobrado, 2.1)] },
  { entrada: true, pontos: [largoCasas, [-13.7, -8.8], [-11.4, -10.9], [-10.65, -12.4], ...acesso(CASAS.pedra, 2)] },
  { entrada: true, pontos: [largoVaranda, [14.5, -5.9], ...acesso(CASAS.varanda, 2.9)] },
  {
    entrada: true, alternarQuadradas: true,
    pontos: [largoVaranda, [13.4, -7.3], [12.65, -9.6], [10.3, -12], [8.8, -14], [9, -15.4], ...acesso(MOINHO, 2.4)],
  },
];

export function distanciaTrilha(x: number, z: number) {
  let menor = Infinity;
  for (const { pontos } of TRILHAS) {
    for (let i = 1; i < pontos.length; i++) {
      const [a, b] = pontos[i - 1], dx = pontos[i][0] - a, dz = pontos[i][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      menor = Math.min(menor, (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2);
    }
  }
  return Math.sqrt(menor);
}

// As peças menores que uma célula, como os seixos, precisam se apoiar no
// triângulo renderizado mesmo quando o relevo é curvo.
export const LADO = 200;
export const DIVISOES = 340;
const PASSO = LADO / DIVISOES;

export function piso(x: number, z: number) {
  const x0 = Math.floor(x / PASSO) * PASSO, z0 = Math.floor(z / PASSO) * PASSO;
  const u = (x - x0) / PASSO, v = (z - z0) / PASSO;
  const b = altura(x0, z0 + PASSO), d = altura(x0 + PASSO, z0);
  if (u + v <= 1) return (1 - u - v) * altura(x0, z0) + u * d + v * b;
  return (u + v - 1) * altura(x0 + PASSO, z0 + PASSO) + (1 - u) * b + (1 - v) * d;
}

const CIMA = new Vector3(0, 1, 0);

// Meça a inclinação sob a área de apoio inteira, suavizando as emendas entre triângulos.
export function orientarNoPiso(x: number, z: number, raio: number, giro: number) {
  const normal = new Vector3(
    piso(x - raio, z) - piso(x + raio, z),
    2 * raio,
    piso(x, z - raio) - piso(x, z + raio),
  ).normalize();
  return new Quaternion().setFromUnitVectors(CIMA, normal).multiply(new Quaternion().setFromAxisAngle(CIMA, giro));
}
