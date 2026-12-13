import { Quaternion, Vector3 } from "three";

// Relevo do sítio: uma ilha com morro, praia e mar em volta. Mesma função para a malha, a grama e o chão do pet.
export const RAIO = 70;
export const INICIOS = {
  vale: [0, 4],
  praia: [4, -42.4],
  mirante: [-26, -36.3],
} as const;
export const FAROL = { x: 21, z: -34, raio: 1.65 };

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

export const VAGAS = {
  cao: [[1.7, 0], [5.4, -3.5], [3.2, -7.5], [11, -9], [7.5, -14], [17, -17], [11, -19], [24, -32]],
  gato: [[-1.7, 0], [-5.4, -3.5], [-3.2, -7.5], [-11, -9], [-7.5, -14], [-17, -17], [-18, -28], [-28, -24]],
} as const;

// Deixe o avatar um pouco ao lado, sem cobrir o pet na câmera.
export function pontoDeEncontro(x: number, z: number) {
  return [x - Math.sign(x) * 0.88, z + 1.05] as const;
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
