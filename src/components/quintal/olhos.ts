import { MathUtils } from "three";

// O mesmo pulso move as duas pálpebras. No repouso longo, elas só abrem ao levantar.
export function fecharOlhos(tempo: number, semente: number, deitado?: number) {
  const fase = (tempo + (semente % 83) * 0.17) % (3.6 + (semente % 17) * 0.12);
  const suave = MathUtils.smoothstep;
  const piscar = suave(fase, 2.3, 2.39) * (1 - suave(fase, 2.41, 2.56));
  if (deitado === undefined) return piscar;
  const dormir = suave(deitado, 1.2, 1.86) * (1 - suave(deitado, 8.05, 8.53));
  return Math.max(piscar, dormir);
}

// _OLHO no GLB mede a posição em relação à órbita no rosto em repouso.
// A íris permanece no lugar enquanto a pálpebra cobre a córnea.
export const OLHOS = /* glsl */ `
varying vec3 vOlho;
uniform bool uGato;
uniform vec3 uIris;
uniform float uFechar;

float borda(float d, float aa) { return 1.0 - smoothstep(-aa, aa, d); }

void olhar(inout vec3 pelo, inout float rugosidade, inout vec3 reflexo) {
  vec2 p = vOlho.xy;
  // Compensa a inclinação da testa, para a pupila ficar vertical vista de frente.
  p.x -= (uGato ? 0.25 : 0.33) * p.y;
  float aa = clamp(0.55 * max(fwidth(p.x), fwidth(p.y)), 0.008, 0.65);
  if (abs(vOlho.z) < 0.92 || max(abs(p.x), abs(p.y)) > 1.65) return;

  // Canto externo mais alto nos gatos. A pálpebra superior desce mais que a inferior.
  float arco = pow(max(0.0, 1.0 - p.x * p.x), uGato ? 0.84 : 0.64);
  float y = p.y - (uGato ? 0.125 : -0.16) * p.x;
  float linha = -0.24 * arco;
  float topo = mix((uGato ? 0.79 : 0.90) * arco, linha, uFechar);
  float base = mix(-0.74 * arco, linha, uFechar);
  float limite = max(abs(p.x) - 1.0, max(y - topo, base - y));
  float abertura = borda(limite, aa) * (1.0 - smoothstep(0.87, 1.0, uFechar));
  float contorno = borda(limite - mix(0.082, 0.145, smoothstep(-0.1, 0.15, y - linha)) * sqrt(arco), aa);
  float sombra = borda(limite - 0.18, 0.37) * (1.0 - smoothstep(1.05, 1.50, abs(p.x)));
  pelo *= 1.0 - sombra * 0.44;
  pelo = mix(pelo, vec3(0.019, 0.011, 0.009), contorno);

  vec2 q = vec2(p.x + 0.061, p.y - 0.036);
  float r = length(q * vec2(1.11, 0.89));
  float pupila = length(q / (uGato ? vec2(0.43, 0.88) : vec2(0.56, 0.68)));
  float fibras = sin(atan(q.y, q.x) * 46.0 + r * 4.0) * (1.0 - smoothstep(0.01, 0.13, aa));
  vec3 iris = uIris * (0.79 - 0.42 * q.y + 0.048 * fibras);
  iris *= 1.0 - 0.88 * smoothstep(0.66, 0.98, r);
  vec3 olho = mix(iris, vec3(0.004, 0.004, 0.006), borda(pupila - 1.0, aa * 1.8));
  olho *= 0.54 + 0.46 * smoothstep(0.0, 0.46, topo - y);
  pelo = mix(pelo, olho, abertura);
  rugosidade = mix(rugosidade, 0.68, abertura);

  // A luz vem do mesmo lado para os dois olhos, inclusive na metade espelhada.
  vec2 luz = vec2(q.x * sign(vOlho.z), q.y);
  float brilho = borda(length(luz - vec2(0.22, 0.28)) - 0.108, aa + 0.04);
  brilho += 0.44 * borda(length(luz - vec2(-0.24, -0.22)) - 0.046, aa + 0.02);
  float ceu = smoothstep(-0.04, 0.54, q.y) * (1.0 - smoothstep(0.5, 1.0, r));
  reflexo += abertura * (vec3(0.037, 0.053, 0.070) * ceu + vec3(0.95) * brilho);
}
`;
