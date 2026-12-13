// node scripts/cumulos.mjs — integra a densidade e a iluminação dos cúmulos
// uma vez. A cena e o reflexo no mar consultam a mesma textura compacta.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const W = 2048, H = 512, planos = 100;
const volume = new Uint8Array(W * H * planos);
const profundidade = new Float32Array(W * H);
let estado = 140423;
const rand = () => (estado = estado * 16807 % 2147483647) / 2147483647;
const tabela = Float32Array.from({ length: 128 ** 3 }, () => rand() - 0.5);
const suave = t => t * t * (3 - 2 * t);
const limitar = t => Math.min(1, Math.max(0, t));
function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const a = suave(x - i), b = suave(y - j), c = suave(z - k);
  const x0 = i & 127, x1 = (i + 1) & 127;
  const y0 = (j & 127) * 128, y1 = ((j + 1) & 127) * 128;
  const z0 = (k & 127) * 16384, z1 = ((k + 1) & 127) * 16384;
  const q = (u, v) => tabela[u + v + x0] * (1 - a) + tabela[u + v + x1] * a;
  return (q(y0, z0) * (1 - b) + q(y1, z0) * b) * (1 - c) + (q(y0, z1) * (1 - b) + q(y1, z1) * b) * c;
}

// Cada banco tem uma base larga e uma sequência de torres menores.
function elipsoide(cx, cy, rx, ry, rz, base) {
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= cy + ry && y < H; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
      if (d <= 0) continue;
      const i = y * W + (x & (W - 1));
      profundidade[i] = Math.max(profundidade[i], rz * Math.sqrt(d) * limitar((y - base) / 21));
    }
  }
}

function banco(x, y, r, largura) {
  const base = y - .32 * r;
  elipsoide(x, y, largura, r * .47, r * .68, base);
  for (let i = 0; i < 18; i++) {
    const dx = (rand() * 2 - 1) * largura;
    const a = (1 - Math.abs(dx / largura)) * r;
    const raio = a * (.36 + rand() * .68) + r * .19;
    elipsoide(x + dx, y + raio * (rand() * .87 + .37), raio * (.77 + rand()), raio, raio, base);
  }
}
banco(171, 92, 48, 155);
banco(468, 136, 98, 217);
banco(687, 82, 46, 123);
banco(897, 51, 36, 139);
banco(1077, 147, 31, 82);
banco(1218, 111, 52, 104);
banco(1425, 116, 93, 212);
banco(1678, 155, 41, 144);
banco(1902, 71, 39, 78);
banco(885, 414, 38, 174);

// Irregularidades do contorno, em três escalas de turbulência.
const campo = new Float32Array(W * H);
for (let i = 0; i < campo.length; i++) {
  const x = i % W, y = Math.floor(i / W);
  const vento = a => 38 * ruido(x / 74, y / 57, a) + 16 * ruido(x / 24, y / 19, 2*a) + 7 * ruido(x / 7, y / 5, 3*a);
  const u = Math.round(x + vento(10)), v = Math.round(y + vento(20) * .8);
  campo[i] = profundidade[v * W + (u & (W - 1))] || 0;
}
for (let z = 0; z < planos; z++) {
  const dz = Math.abs((z - 50) * 3);
  for (let i = 0; i < campo.length; i++) {
    const d = campo[i];
    if (d < dz - 42 || d === 0) continue;
    let x = (i % W) * .014, y = Math.floor(i / W) * .017, t = z * .043;
    let n = 0;
    for (let o = 0, a = 1; o < 6; o++, a *= .54) {
      n += a * ruido(x, y, t);
      x = x * 2.07 + 2; y = y * 2.07 + 15; t *= 2.07;
    }
    const massa = d - dz - 13 + n * 94;
    volume[z * W * H + i] = 255 * limitar(massa / 24) * limitar(d / 39);
  }
}

const imagem = Buffer.alloc(W * H * 2);
for (let i = 0; i < profundidade.length; i++) {
  const x = i % W, y = Math.floor(i / W);
  if (campo[i] === 0) continue;
  let luz = 0, opacidade = 0;
  for (let z = 0; z < planos; z++) {
    const massa = volume[z * W * H + i] / 255;
    if (massa === 0) continue;
    // Absorção ao longo da luz solar e luz difusa vinda do alto.
    let sombra = 0, ceu = 0;
    for (const s of [1, 2, 4, 7, 11, 17, 24, 32]) {
      const u = x + Math.round((843 - x) * .003 * s), v = y + 2 * s;
      if (z + s < planos && v < H) sombra += volume[(z + s) * W * H + u + v * W] / 255;
      if (y + s * 4 < H) ceu += volume[z * W * H + i + 4 * s * W] / 255;
    }
    const peso = (1 - opacidade) * (1 - Math.exp(-massa * .21));
    luz += peso * (.72 * Math.exp(-sombra * .25) + .42 * Math.exp(-ceu * .28));
    opacidade += peso;
    if (opacidade > .998) break;
  }
  const idx = 2 * ((H - 1 - y) * W + x);
  imagem[idx] = 255 * limitar(luz / Math.max(.01, opacidade));
  imagem[idx + 1] = 255 * opacidade;
}

await mkdir("public/ambiente", { recursive: true });
await sharp(imagem, {raw:{width:W, height:H, channels:2}})
  .webp({ quality: 94, alphaQuality: 95 }).toFile("public/ambiente/cumulos.webp");
