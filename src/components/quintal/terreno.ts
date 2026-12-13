import { Quaternion, Vector3 } from "three";

// Relevo do quintal: uma ilha com morro, praia e mar em volta. Mesma função para a malha, a grama e o chão do pet.
export const RAIO = 70;
export const INICIOS = {
  vale: [0, 4],
  praia: [4, -42.4],
  mirante: [-26, -36.3],
} as const;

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
  const r = Math.hypot(x, z * 1.15) / RAIO + (ruido(x * 0.05, z * 0.05) - 0.5) * 0.25;
  const ilha = 1 - suave(0.6, 1.05, r);
  const penhasco = 9 * (1 - suave(5, 18, Math.hypot(x - 21, z + 34) + 3 * ruido(x * 0.17, z * 0.17)));
  const morro = Math.exp(-((x + 30) ** 2 + (z + 32) ** 2) / 400) * 9;
  const ondas = (ruido(x * 0.08, z * 0.08) - 0.5) * 2.4 + (ruido(x * 0.25, z * 0.25) - 0.5) * 0.5;
  return ilha * (2.2 + ondas + morro + penhasco) - (1 - ilha) * 4;
}

export const AREIA = 0.9; // abaixo disso é praia; abaixo de 0,3 o pet não anda
export const andavel = (x: number, z: number) => piso(x, z) > 0.3;

// Um cercadinho por espécie, um de cada lado da trilha central, de frente
// para quem chega. O +z local é a frente (cerca voltada para a trilha).
export const CERCADO = { largura: 8, fundo: 6, fila: 1.6 } as const;
export const CERCADOS = {
  cao: { x: 10.5, z: 4, giro: -Math.PI / 2 },
  gato: { x: -11, z: 3.5, giro: Math.PI / 2 },
} as const;

export function noCercado(c: { x: number; z: number; giro: number }, lx: number, lz: number) {
  const cos = Math.cos(c.giro), sin = Math.sin(c.giro);
  return [c.x + cos * lx + sin * lz, c.z - sin * lx + cos * lz] as const;
}

// Fila de até seis pets atrás da cerca da frente, do meio para as pontas.
const FILA = [-0.6, 0.6, -1.8, 1.8, -3, 3];
const fila = (c: (typeof CERCADOS)["cao"] | (typeof CERCADOS)["gato"]) =>
  FILA.map((lx) => [...noCercado(c, lx, CERCADO.fila), c.giro] as const);
export const VAGAS = { cao: fila(CERCADOS.cao), gato: fila(CERCADOS.gato) };

// Deixe o avatar um pouco ao lado, sem cobrir o pet na câmera.
// Do lado de fora da cerca, de frente para o pet.
export function pontoDeEncontro(x: number, z: number, giro: number) {
  const d = CERCADO.fundo / 2 - CERCADO.fila + 1;
  return [x + Math.sin(giro) * d, z + Math.cos(giro) * d] as const;
}

// Uma trilha de aproximadamente 1,8 m, dividida em dois caminhos.
export function centroTrilha(z: number, lado: number) {
  return Math.sin(z * 0.25) * 0.55 + lado * Math.max(0, 1 - z) * 0.74;
}

export function distanciaTrilha(x: number, z: number) {
  const lado = x < centroTrilha(z, 0) ? -1 : 1;
  return Math.hypot(x - centroTrilha(z, lado), Math.max(0, z - 22, -34 - z));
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
