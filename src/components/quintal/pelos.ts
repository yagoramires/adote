import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";

export const PADRAO = {
  solido: 0, bicolor: 1, tigrado: 2, pontas: 3, malhado: 4, sela: 5, tricolor: 6, mascara: 7,
} as const;

const LADO = 256;
let textura: DataTexture | undefined;

// Fios afilados sobrepostos em duas escalas. Um único ladrilho, gerado uma
// vez, com mipmaps para que os pelos se fundam ao afastar a câmera.
export function texturaDeFios() {
  if (textura) return textura;
  const lado = LADO;
  const fibras = new Float32Array(lado * lado);
  const pixels = new Uint8Array(lado * lado * 4);
  let s = 751;
  const sorte = () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const indice = (x: number, y: number) => (x & (lado - 1)) + (y & (lado - 1)) * lado;
  for (let i = 0; i < 8400; i++) {
    const x = Math.floor(sorte() * lado), y = sorte() * lado;
    const comprimento = Math.floor(8 + 24 * sorte());
    const curva = (sorte() - 0.5) * 2.6, tom = (sorte() - 0.5) * 1.7;
    for (let j = 0; j < comprimento; j++) {
      const t = j / comprimento;
      const v = y + t * curva + Math.sin((x + j) * Math.PI / 32 + Math.cos(y * Math.PI / 16)) * 0.9;
      const k = Math.floor(v), f = v - k;
      const valor = tom * Math.sin(t * Math.PI);
      fibras[indice(x + j, k)] += valor * (1 - f);
      fibras[indice(x + j, k + 1)] += valor * f;
    }
  }
  for (let i = 0; i < fibras.length; i++) {
    pixels[i * 4] = 128 + 120 * Math.tanh(fibras[i] * 1.7);
    pixels[i * 4 + 1] = Math.floor(sorte() * 256);
    pixels[i * 4 + 3] = 255;
  }
  // G e B contêm as duas fatias adjacentes do ruído 3D, numa única leitura.
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      pixels[indice(x, y) * 4 + 2] = pixels[indice(x + 37, y + 17) * 4 + 1];
    }
  }
  textura = new DataTexture(pixels, lado, lado);
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.magFilter = LinearFilter;
  textura.minFilter = LinearMipmapLinearFilter;
  textura.generateMipmaps = true;
  textura.needsUpdate = true;
  return textura;
}

export const PELAGEM_GLSL = /* glsl */ `
uniform int uPadrao;
uniform vec3 uCor0, uCor1, uCor2;
uniform float uSemente;
uniform sampler2D uFios;
varying vec3 vPelo, vNormalPelo;
varying vec4 vRegiao;

float ruido(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  vec2 uv = i.xy + vec2(37.0, 17.0)*i.z + f.xy + 0.5;
  vec2 fatias = textureLod(uFios, uv/${LADO}.0, 0.0).gb;
  return mix(fatias.x, fatias.y, f.z) - 0.5;
}
float elipse(vec2 p, vec2 centro, vec2 raio) {
  return 1.0 - smoothstep(0.67, 1.08, length((p-centro)/raio));
}

// Na lateral, os pelos caem dos ombros para a garupa. Nas patas e na cauda
// acompanham o eixo do membro. O dorso e a face têm projeções próprias.
float fios(vec3 p, float vertical, float rosto) {
  vec3 n = abs(normalize(vNormalPelo));
  vec3 pesos = n*n; pesos *= pesos*pesos;
  pesos /= max(0.001, pesos.x + pesos.y + pesos.z);
  vec2 flanco = vec2(p.x, p.y - 0.14*p.x + 0.055*sin(p.x*3.1));
  vec2 dorso = vec2(p.x, p.z + 0.08*p.x*p.z);
  vec2 frente = vec2(p.y, p.z * (1.0 + 0.21*sin(p.y*2.8)));
  vec2 escala = vec2(0.46, 0.98) * mix(1.0, 1.65, rosto);
  vec3 tons = vec3(
    texture2D(uFios, frente*escala).r,
    texture2D(uFios, dorso*escala).r,
    texture2D(uFios, flanco*escala).r);
  float perna = texture2D(uFios, vec2(p.y, p.x + 0.11*p.y)*escala).r;
  tons.z = mix(tons.z, perna, smoothstep(0.54,0.72,vertical));
  return dot(tons, pesos) - 0.5;
}

float fibra;
vec3 penugem(vec3 normalPele, vec3 vista, vec3 cor) {
  float rasante = pow(1.0-clamp(dot(normalPele, normalize(vista)), 0.0, 1.0), 3.0);
  return (0.036 + 0.16 * sqrt(cor)) * rasante * (1.0 + fibra * 1.25);
}

vec3 pelagem() {
  vec3 p = vPelo;
  float x = p.x, y = p.y, z = abs(p.z);
  float cabeca = vRegiao.x, cauda = vRegiao.y;
  float pernas = clamp(vRegiao.z + vRegiao.w, 0.0, 1.0);
  float corpo = 1.0 - max(cauda, max(cabeca, pernas));
  float s = uSemente * 73.0;
  // Atenua as variações menores que um pixel para evitar cintilação à distância.
  vec3 pixel = fwidth(p);
  float largura = max(pixel.x, max(pixel.y, pixel.z));
  float n = ruido(p*2.25 + s);
  float fino = ruido(p*11.0 - s)*(1.0-smoothstep(0.045,0.16,largura));
  // Pequenos desvios agrupam os fios em mechas sem formar uma grade nos ombros.
  vec3 desvio = vec3(n-fino*0.21, n+fino*0.20, -n+fino*0.31)*0.038;
  fibra = fios(p + desvio, max(pernas, cauda) + fino*0.32, cabeca);
  float bordaPelo = n*0.116 + fino*0.054 + fibra*0.072;
  float h = y + bordaPelo;
  float lado = z + 0.45*bordaPelo;
  float comprimento = x + 0.96*bordaPelo;
  // Caudas em repouso quase horizontais. A do cão dobra para a esquerda.
  float rabo = uGato ? -x-2.05 : 0.55*(-x-1.70) - 0.84*(p.z+0.35);
  float pontaCauda = smoothstep(uGato ? 0.96 : 0.66, uGato ? 1.12 : 0.82, rabo + bordaPelo);
  float linha = uGato ? 1.27 : 1.39;
  float barriga = corpo * (1.0 - smoothstep(linha-0.20, linha+0.22, h));
  float ombro = uGato ? 0.57 : 0.92;
  float peito = smoothstep(ombro-0.38,ombro+0.34,comprimento) * (1.0-smoothstep(2.08,2.48,h))
              * (1.0-smoothstep(0.30,0.54,lado+0.12*(h-linha))) * (1.0-pernas);
  float gola = smoothstep(ombro+0.12,ombro+0.58,comprimento) * (1.0-smoothstep(0.13,0.36,lado))
             * (1.0-smoothstep(uGato ? 2.19 : 2.42,uGato ? 2.51 : 2.75,h));
  float meias = pernas * (1.0-smoothstep(0.21,0.39,h + n*0.16 + 0.08*sin(s+4.0*x+p.z*3.0)));

  // Centros das órbitas de OLHO_IA em scripts/pets.py.
  vec2 olho = uGato ? vec2(0.25,2.78) : vec2(0.21,3.15);
  vec2 face = vec2(z,h);
  float frente = smoothstep(uGato ? 1.29 : 1.73, uGato ? 1.61 : 2.10,x);
  // A cor das orelhas acompanha a posição de repouso.
  float orelha = uGato ? smoothstep(3.00,3.20,h)*smoothstep(0.19,0.37,z)
                       : smoothstep(0.36,0.54,z)*smoothstep(2.99,3.22,h);
  float queixo = frente * (1.0-smoothstep(olho.y-0.32,olho.y-0.10,h));
  float focinho = max(queixo, frente * elipse(face, vec2(0.0,olho.y-0.23), vec2(0.29,0.22)));
  float faixa = frente * (1.0-smoothstep(0.038,0.095,z + 0.47*bordaPelo + 0.075*sin(6.0*(y-olho.y))));
  float sobrancelha = frente * elipse(face, olho+vec2(0.0,0.13), vec2(0.106,0.055));
  float branco = max(max(peito,barriga),max(gola,max(meias,focinho)));
  float dorso = smoothstep(linha, linha+0.91,h) * corpo;
  vec3 cor = uCor0;

  if (uPadrao == ${PADRAO.solido}) {
    // Subpelo mais claro, pontas das orelhas e linha dorsal mais escuras.
    cor = mix(cor,uCor1,clamp(0.30*dorso + 0.55*orelha + 0.24*cauda + 0.12*n,0.0,1.0));
    cor = mix(cor,uCor2,max(0.66*max(barriga,max(peito,0.53*gola)),0.58*focinho + 0.16*sobrancelha));
  } else if (uPadrao == ${PADRAO.bicolor} || uPadrao == ${PADRAO.mascara}) {
    float babador = max(branco, faixa * (1.0-smoothstep(olho.y, olho.y+0.27,h)));
    if (uPadrao == ${PADRAO.mascara}) {
      // Máscara cinza, testa recortada e bochechas claras.
      float bochecha = frente * smoothstep(0.065,0.21,z) * (1.0-smoothstep(olho.y,olho.y+0.11,h));
      babador = max(babador,max(bochecha,faixa));
      babador = max(babador,pernas*(1.0-smoothstep(0.64,0.94,h)));
    }
    cor = mix(uCor0,uCor1,max(0.54*dorso,0.65*orelha));
    cor = mix(cor,uCor2,smoothstep(0.24,0.76,babador + fibra*0.11));
  } else if (uPadrao == ${PADRAO.tigrado}) {
    // Listras curvas que nascem no dorso, se afinam e quebram antes da barriga.
    float curva = ruido(vec3(x*1.3,y*1.6,p.z*0.8)+s+6.0);
    float onda = 15.6*x + (y-linha)*(2.2*x-3.5) + 7.9*curva + 3.6*n + 0.79*fino + s;
    float falha = ruido(vec3(x*3.75,y*1.48,p.z)+9.3+s);
    float grupo = cos(onda*0.437 + 2.9*curva);
    float ponta = smoothstep(linha-0.23,linha+0.61,h + falha*1.6 + 0.32*grupo);
    float marca = cos(onda) + 0.62*fibra + 0.63*fino + 1.18*falha + 0.24*grupo;
    float listras = smoothstep(0.08,1.0,marca + 0.6*(ponta-1.0))*ponta;
    float anel = smoothstep(-0.33,0.64,cos(18.3*h + 1.45*n + x*2.2 + 0.63*sin(6.4*y+s)));
    listras = mix(listras,anel * smoothstep(0.26,1.05,h)*0.75,pernas);
    listras = mix(listras,max(pontaCauda, smoothstep(-0.25,0.58,cos(20.0*rabo + 1.45*n + fino))),cauda);
    if (uGato) {
      float testa = abs(z - 0.07 - 0.095*sin(8.0*(y-olho.y-0.10)) + 0.22*bordaPelo);
      float m = (1.0-smoothstep(0.014,0.049,testa)) * smoothstep(olho.y+0.04,olho.y+0.18,y);
      m = max(m,smoothstep(olho.y+0.13,olho.y+0.28,h)*(1.0-smoothstep(0.01,0.045,abs(lado-0.04))));
      float bochecha = smoothstep(0.04,0.19,z-0.17) * (1.0-smoothstep(olho.y-0.13,olho.y,y));
      float risco = smoothstep(0.1,0.75,cos(36.0*(y+0.32*x+0.24*bordaPelo)));
      listras = mix(listras,max(m,bochecha*risco),cabeca);
      listras = max(listras,0.80*corpo*smoothstep(2.15,2.43,h)*(1.0-smoothstep(0.06,0.18,z)));
    } else {
      float mechas = onda*1.62 - y*6.7 + fino*3.1;
      float rajado = smoothstep(-0.4,1.1,cos(mechas) + 0.48*sin(mechas*1.8) + 2.2*falha + fibra*1.2);
      listras = mix(rajado*0.85,listras*0.40,pernas+cauda);
      listras = mix(listras,0.55+0.44*orelha,cabeca);
    }
    cor = mix(uCor0,uCor1,clamp(listras*0.93+orelha*0.42,0.0,1.0));
    cor = mix(cor,uCor2,max(max(barriga,peito)*0.85, uGato ? max(meias,max(focinho,0.7*sobrancelha)) : 0.3*queixo));
  } else if (uPadrao == ${PADRAO.pontas}) {
    float mascara = frente * elipse(face,vec2(0.0,olho.y-0.12),vec2(0.56,0.52));
    float extremidades = max(max(orelha,mascara),max(cauda,pernas*(1.0-smoothstep(0.38,1.18,h))));
    cor = mix(uCor0,uCor2,0.43*dorso + 0.52*extremidades);
    cor = mix(cor,uCor1,smoothstep(0.1,1.0,extremidades));
  } else if (uPadrao == ${PADRAO.malhado}) {
    // Pintas de dois tamanhos, com contorno irregular e menos densidade nas patas.
    float manchas = ruido(p*3.65 + s) + 0.32*ruido(p*6.8-s) + 0.17*fino;
    float pinta = smoothstep(0.138,0.202,manchas + 0.08*fibra - 0.11*pernas);
    float tapaOlho = elipse(vec2(p.z,h),olho,vec2(0.23,0.27))*frente;
    cor = mix(cor,uCor1,max(orelha,max(tapaOlho,pinta*(1.0-focinho))));
  } else if (uPadrao == ${PADRAO.sela}) {
    float botas = pernas * (1.0-smoothstep(0.51,1.27,h + 0.35*n));
    float flanco = (1.0-smoothstep(linha-0.22,linha+0.29,h+0.12*sin(3.4*x))) * (1.0-cauda);
    float canela = max(max(botas,flanco),max(peito*0.79,sobrancelha));
    canela = max(canela,focinho);
    cor = mix(uCor0,uCor1,smoothstep(0.12,0.86,canela + fibra*0.12));
    cor = mix(cor,uCor2,0.36*max(queixo,sobrancelha));
  } else if (uPadrao == ${PADRAO.tricolor}) {
    float bloco = ruido(p*1.29+s) + 0.24*fino + 0.12*fibra;
    float preto = smoothstep(-0.06,0.04,bloco);
    float sela = smoothstep(linha-0.02,linha+0.35,h+0.48*n+0.11*sin(3.2*x)) * (1.0-smoothstep(ombro-0.52,ombro+0.35,comprimento+0.55*n));
    float malha = smoothstep(0.01,0.13,ruido(p*1.43+24.0-s)+0.26*n+0.075*fibra);
    float limpo = max(branco,max(faixa,pernas*(1.0-smoothstep(0.48,0.98,h))));
    cor = mix(uCor0,uCor1,uGato ? preto : max(sela,preto*max(orelha,cauda)));
    if (uGato) limpo = max(limpo,malha*(1.0-max(cabeca,cauda)));
    else limpo = max(limpo,cauda*pontaCauda);
    cor = mix(cor,uCor2,smoothstep(0.31,0.64,limpo));
  }

  // Sulco entre o nariz e o lábio, acompanhando o volume do focinho.
  float raio = uGato ? 0.115 : 0.165;
  float u = z / raio;
  float labio = (uGato ? 2.49 : 2.74) + raio * (0.15*exp(-8.0*u*u) + 0.11*u*u);
  float sulco = max(z, max(labio-y, y-(uGato ? 2.60 : 2.89)));
  float boca = min(abs(y-labio), sulco);
  float peso = smoothstep(uGato ? 1.60 : 2.14, uGato ? 1.72 : 2.35, x)
             * (1.0-smoothstep(1.12,1.85,u));
  float espessura = raio * 0.049;
  float suavidade = espessura + 0.6*max(pixel.y,pixel.z);
  float linhaBoca = 1.0-smoothstep(espessura-suavidade,espessura+suavidade,boca);
  cor = mix(cor,vec3(0.035,0.013,0.009),peso*linhaBoca*0.93);

  // Folículos em duas fileiras nas laterais do focinho.
  vec2 centro = uGato ? vec2(1.76,2.54) : vec2(2.46,2.82);
  vec2 f = (p.xy-centro) / (uGato ? vec2(0.065,0.06) : vec2(0.086,0.069));
  f.x += f.y*0.42;
  float pontos = 1.0-smoothstep(0.08,0.22,length(fract(f+0.5)-0.5));
  float bigode = elipse(f,vec2(0.0),vec2(2.36,1.68)) * smoothstep(0.12,0.22,z);
  cor *= 1.0 - pontos*bigode*0.54*(1.0-smoothstep(0.012,0.041,largura));
  float mascaraOlho = abs(vOlho.z)*(1.0-smoothstep(0.87,1.50,length(vOlho.xy)));
  float detalhe = (1.0-mascaraOlho) * (fibra*0.56 + 0.14*fino + 0.10*n);
  return cor * (1.0 + detalhe);
}
`;
