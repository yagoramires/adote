// Relevo do sítio: uma ilha com morro, praia e mar em volta. Mesma função para a malha, a grama e o chão do pet.
export const RAIO = 70;

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function ruido(x: number, z: number) {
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
  const morro = Math.exp(-((x + 30) ** 2 + (z + 32) ** 2) / 500) * 11;
  const ondas = (ruido(x * 0.08, z * 0.08) - 0.5) * 2.4 + (ruido(x * 0.25, z * 0.25) - 0.5) * 0.5;
  return ilha * (2.2 + ondas + morro) - (1 - ilha) * 4;
}

export const AREIA = 0.9; // abaixo disso é praia; abaixo de 0,3 o pet não anda
export const andavel = (x: number, z: number) => altura(x, z) > 0.3;
