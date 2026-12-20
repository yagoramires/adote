"use client";

import { Cat, Dog, List } from "@phosphor-icons/react";
import { Html, useAnimations, useGLTF, useProgress } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Marca } from "@/components/marca";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { TAXAS, amortecer } from "./seguir";
import { CartaoCasa, CartaoNoMundo, HistoriaPet } from "./cartao";
import type { AnimalPublico } from "@/lib/publico";
import { cn } from "@/lib/utils";
import { girar, useOrbita, type Orbita } from "./orbita";
import { criarApoio } from "./apoio";
import { Joystick, type Vetor } from "./joystick";
import { Dialogo } from "./dialogo";
import { VELOCIDADES, medidasPet, type Marcha } from "./escala";
import { corpoPet, mover, obstaculosFixos, RAIO_AVATAR, rota, type Disco, type Posicao } from "./colisao";
import { criarPressao, type Pressao } from "./pressao";
import { Chao } from "./chao";
import { criarTerreno } from "./gramado";
import { Natureza } from "./natureza";
import { Construcoes } from "./construcoes";
import { BRUMA, COR_SOL, SOL } from "./atmosfera";
import { GUIA, INICIOS, LONGE_DO_CERCADO, PORTAS, RAIO, vagasDoCercado, orientarNoPiso, piso, pontoDeEncontro } from "./terreno";
import { PELAGEM_AVATAR, hashTexto, materialPelagem, pelagemDe, prepararPelo, type Pelagem } from "./pelagem";
import { proximaAcao, pontoNaClareira, sementeira, type Acao } from "./comportamento";

export type PetNoMapa = { slug: string; perfil?: string; nome: string; especie: "cao" | "gato"; porte: "P" | "M" | "G"; foto: string | null; animal?: AnimalPublico };

// Câmera na escala de um pet, com o mesmo ângulo e a mesma inércia.
const OFFSET = new THREE.Vector3(0, 1.8, 4.9);
const MIRA = new THREE.Vector3(0, 1.38, -2.2);

const tempo = { value: 0 };

// Quaternius Animal Pack Vol.2 refeito por scripts/pets.py: GLB olhando para +X
// com Idle, Walking e os clipes de comportamento (comportamento.ts).
const ANIMAIS = { cao: "/modelos/animais/Dog.glb", gato: "/modelos/animais/Cat.glb" };
const MODELO_GUIA = "/modelos/pessoas/Menina.glb";
for (const url of [...Object.values(ANIMAIS), MODELO_GUIA]) useGLTF.preload(url);
const FOCINHO_ROSA = new THREE.MeshStandardMaterial({ color: "#e8a3ae", roughness: 0.7 });

// Comportamentos tocam uma vez e param na última pose; Idle e as marchas repetem.
const MARCHAS = new Set<string>(["Walking", "Trote", "Correr"]);
// O galope também tem intervalos em que nenhuma pata toca o terreno.
const COM_VOO = new Set<string>(["Pular", "Brincar", "Correr"]);
const TRANSICAO = 0.35;
function tocar(a: THREE.AnimationAction, unica: boolean) {
  a.reset().setLoop(unica ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  a.clampWhenFinished = unica;
  a.fadeIn(TRANSICAO).play();
}

type AnimalProps = {
  especie: PetNoMapa["especie"]; porte: PetNoMapa["porte"]; pelagem: Pelagem; acao: Acao;
  velocidade: number; ritmo?: number; terreno?: boolean; pressao?: Pressao; fase?: number; semente?: number; aoTerminar?: () => void;
};

export function Animal({ especie, porte, pelagem, acao, velocidade, ritmo = 1, terreno, pressao, fase = 0, semente = 0, aoTerminar }: AnimalProps) {
  // Memorizado: um objeto novo a cada render refaria o efeito abaixo e reiniciaria o clipe.
  const { escala, x, y, passadas } = useMemo(() => medidasPet(especie, porte), [especie, porte]);
  const gltf = useGLTF(ANIMAIS[especie]);
  const { copia, atualizarOlhos } = useMemo(() => {
    prepararPelo(gltf.scene);
    const c = cloneSkeleton(gltf.scene);
    const { material: pelo, atualizarOlhos } = materialPelagem(pelagem, semente, especie);
    c.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      const nome = (m.material as THREE.Material).name;
      // A esfera de descarte dos detalhes do focinho fica na pose inicial enquanto
      // a cabeça gira. Mantenha essa parte pequena visível durante o clipe.
      if (nome === "Pink" || nome === "Nariz" || nome === "Lingua") m.frustumCulled = false;
      if (nome === "Pink") m.material = FOCINHO_ROSA;
      else if (m.geometry.hasAttribute("aPelo")) m.material = pelo;
    });
    return { copia: c, atualizarOlhos };
  }, [gltf, pelagem, semente, especie]);
  const { actions, mixer } = useAnimations(gltf.animations, copia);
  const apoiar = useMemo(() => criarApoio(copia, terreno ? piso : undefined), [copia, terreno]);
  const misturaAte = useRef(0);
  const vooAte = useRef(0);
  const terminar = useRef(aoTerminar);
  useEffect(() => void (terminar.current = aoTerminar), [aoTerminar]);
  const nome = acao === "Andar" ? "Walking" : acao;
  const marcha = MARCHAS.has(nome);
  useEffect(() => {
    const a = actions[nome];
    if (!a) return;
    misturaAte.current = mixer.time + TRANSICAO;
    tocar(a, !marcha && nome !== "Idle");
    const fim = (e: { action: THREE.AnimationAction }) => e.action === a && terminar.current?.();
    mixer.addEventListener("finished", fim);
    return () => {
      mixer.removeEventListener("finished", fim);
      if (COM_VOO.has(nome)) vooAte.current = mixer.time + TRANSICAO;
      a.fadeOut(TRANSICAO);
    };
  }, [actions, mixer, nome, marcha]);
  // Ajustar o ritmo sem reiniciar o ciclo preserva a pata que já está no chão.
  useEffect(() => {
    const a = actions[nome];
    if (!a) return;
    const escalaTempo = marcha
      ? velocidade * a.getClip().duration / passadas[nome as Marcha]
      : nome === "Idle" ? 0.8 + fase * 0.25 : 1;
    a.setEffectiveTimeScale(ritmo * escalaTempo);
  }, [actions, marcha, nome, fase, passadas, velocidade, ritmo]);
  // A pressão segue os ossos dos pés animados no GLB.
  const patas = useMemo(() => pressao
    ? ["Bone019", "Bone016", "Bone010", "Bone013"]
      .map(nome => copia.getObjectByName(nome)).filter(p => p !== undefined)
    : [], [copia, pressao]);
  useFrame((_, dt) => {
    atualizarOlhos(mixer.time, acao, actions[nome]?.time ?? 0);
    apoiar(mixer.time < misturaAte.current, COM_VOO.has(acao) || mixer.time < vooAte.current);
    pressao?.atualizar(dt, patas, especie);
  });

  return <primitive object={copia} scale={escala} position={[x, y, 0]} rotation-y={-Math.PI / 2} />;
}

// Figurantes não têm card: falam sobre o site num balão.
type PetNaClareira = PetNoMapa & Posicao & { giro: number; falas?: readonly string[]; vez?: number };

// Cada figurante precisa de um lugar em LONGE_DO_CERCADO (terreno.ts).
const FIGURANTES: (PetNoMapa & { falas: readonly string[] })[] = [
  { slug: "figurante-bolota", nome: "Bolota", especie: "cao", porte: "M", foto: null, falas: [
    "Cada pet do quintal tem um card com a história dele. É só chegar pertinho!",
    "Gostou de alguém? No card tem o botão para falar com quem cuida dele.",
  ] },
  { slug: "figurante-mingau", nome: "Mingau", especie: "gato", porte: "P", foto: null, falas: [
    "Não dá para adotar agora? Ser lar temporário também salva uma vida.",
    "As portas das casinhas levam para lar temporário, doações e finais felizes.",
  ] },
  { slug: "figurante-pacoca", nome: "Paçoca", especie: "cao", porte: "P", foto: null, falas: [
    "Eu sou só figurante! Os pets para adoção aparecem aqui e na página Pets.",
    "Qualquer doação vira ração, vacina e castração para a turma.",
  ] },
];
type Destino = Posicao & { slug?: string };

type BichoProps = {
  pet: PetNaClareira & { corpo: ReturnType<typeof corpoPet> };
  perto: boolean; aberto: boolean;
  aproximar: () => void; abrir: (el: HTMLElement) => void;
  vizinhos: Posicao[];
  avatar: React.RefObject<THREE.Group | null>;
  escolhido: React.RefObject<string | null>;
};

function Bicho({ pet, perto, aproximar, aberto, abrir, vizinhos, avatar, escolhido }: BichoProps) {
  const { altura } = medidasPet(pet.especie, pet.porte);
  const g = useRef<THREE.Group>(null);
  const semente = useMemo(() => hashTexto(pet.slug), [pet.slug]);
  const sorte = useMemo(() => sementeira(semente), [semente]);
  const velocidade = VELOCIDADES[pet.especie].Walking * Math.sqrt(altura / medidasPet(pet.especie, "M").altura);
  const [acao, setAcao] = useState<Acao>("Idle");
  // Passar o mouse mostra o quadro; a saída espera um pouco para dar tempo de chegar nele.
  const [sobre, setSobre] = useState(false);
  const saida = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(saida.current), []);
  const mostrar = (sim: boolean) => {
    clearTimeout(saida.current);
    if (sim) setSobre(true);
    else saida.current = setTimeout(() => setSobre(false), 350);
    document.body.style.cursor = sim ? "pointer" : "";
  };
  const estado = useRef({ x: pet.x, z: pet.z, giro: pet.giro, alvo: null as Posicao | null, ate: 1 + sorte() * 4, anterior: "Idle" as Acao, relogio: 0, perto, ouve: false });
  // Figurantes falam um de cada vez (6 s cada), trocando de frase a cada rodada.
  const [fala, setFala] = useState<number | null>(null);
  const [ouvindo, setOuvindo] = useState(false);
  useEffect(() => {
    const { falas, vez } = pet;
    if (!falas || vez === undefined) return;
    const t = setInterval(() => {
      const agora = performance.now(), turno = Math.floor(agora / 7000);
      const minha = turno % FIGURANTES.length === vez && agora % 7000 < 6000;
      setFala(minha ? Math.floor(turno / FIGURANTES.length) % falas.length : null);
    }, 250);
    return () => clearInterval(t);
  }, [pet]);

  const escolher = () => {
    const e = estado.current;
    let proxima = proximaAcao(pet.especie, e.perto, e.anterior, sorte());
    e.alvo = proxima === "Andar" ? pontoNaClareira(sorte, pet, vizinhos) : null;
    if (proxima === "Andar" && !e.alvo) proxima = "Idle";
    e.anterior = proxima;
    if (proxima === "Idle") e.ate = e.relogio + 1.5 + sorte() * 3;
    setAcao(proxima);
  };

  useFrame((_, dtBruto) => {
    const dt = Math.min(dtBruto, 0.1), e = estado.current;
    e.relogio += dt;
    const visita = perto || escolhido.current === pet.slug;
    if (visita !== e.perto) {
      e.perto = visita;
      if (visita && e.alvo) escolher();
    }
    const visitante = avatar.current!.position;
    // Balões só para quem está por perto, para não poluir a tela com a ilha inteira.
    const ouve = !!pet.falas && Math.hypot(visitante.x - e.x, visitante.z - e.z) < 14;
    if (ouve !== e.ouve) setOuvindo((e.ouve = ouve));
    if (e.alvo) {
      const dx = e.alvo.x - e.x, dz = e.alvo.z - e.z, d = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const virar = Math.atan2(Math.sin(ang - e.giro), Math.cos(ang - e.giro));
      e.giro += virar * (1 - Math.exp(-5 * dt));
      // Pare antes de cruzar o visitante ou outro pet.
      const bloqueia = (p: Posicao) => Math.hypot(p.x - e.x, p.z - e.z) < 1.2 &&
        (p.x - e.x) * dx + (p.z - e.z) * dz > 0;
      if (d < 0.04 || bloqueia(visitante) || vizinhos.some(bloqueia)) {
        e.alvo = null;
        escolher();
      } else if (Math.abs(virar) < 1.2) {
        const passo = Math.min(d, velocidade * dt * (1 - Math.abs(virar) / 1.2));
        e.x += dx / d * passo;
        e.z += dz / d * passo;
      }
    } else if (e.perto) {
      const ang = Math.atan2(visitante.x - e.x, visitante.z - e.z);
      e.giro += Math.atan2(Math.sin(ang - e.giro), Math.cos(ang - e.giro)) * (1 - Math.exp(-4 * dt));
    }
    if (acao === "Idle" && e.relogio > e.ate) escolher();
    pet.corpo.atualizar(e);
    g.current!.position.set(e.x, piso(e.x, e.z), e.z);
    g.current!.quaternion.copy(orientarNoPiso(e.x, e.z, altura * 0.4, e.giro));
  });

  return (
    <group ref={g} onClick={(ev) => { ev.stopPropagation(); aproximar(); }} position={[pet.x, piso(pet.x, pet.z), pet.z]}
      onPointerOver={(ev) => { ev.stopPropagation(); mostrar(true); }} onPointerOut={() => mostrar(false)}>
      {/* Uma área de toque mínima sem aumentar o modelo dos animais pequenos. */}
      <mesh visible={false} position-y={altura / 2}>
        <sphereGeometry args={[Math.max(0.27, altura / 2), 8, 6]} />
      </mesh>
      <Animal terreno especie={pet.especie} porte={pet.porte} pelagem={pelagemDe(pet.especie, pet.slug, pet.animal?.pelagem)} semente={semente}
        acao={acao} velocidade={velocidade} fase={(pet.x * 0.37) % 1.6} aoTerminar={escolher} />
      {pet.falas ? (
        ouvindo && fala !== null && (
          <Html position={[0, altura + 0.15, 0]} zIndexRange={[10, 0]}>
            <p className="relative w-max max-w-52 -translate-x-1/2 -translate-y-full rounded-2xl border-[3px] border-folha-escura bg-white px-3 py-2 text-sm leading-snug text-folha-escura shadow-md select-none after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-x-8 after:border-t-8 after:border-x-transparent after:border-t-folha-escura">
              <strong className="font-heading">{pet.nome}:</strong> {pet.falas[fala]}
            </p>
          </Html>
        )
      ) : (perto || sobre) && (
        // O quadro fica em pé sobre o pet, apoiado pela base.
        <Html position={[0, altura + 0.15, 0]} zIndexRange={[10, 0]}>
          <div className="-translate-x-1/2 -translate-y-full" onPointerEnter={() => mostrar(true)} onPointerLeave={() => mostrar(false)}>
            <CartaoNoMundo pet={pet} oculto={aberto} abrir={abrir} />
          </div>
        </Html>
      )}
    </group>
  );
}

function Avatar({ inicio, especie, pets, alvoRef, joystick, pressao, fixos, orbita, aberto, abrir }: { joystick: Vetor; aberto: string | null; abrir: (pet: PetNoMapa, el: HTMLElement) => void; orbita: Orbita; inicio: [number, number, number]; pressao: Pressao; fixos: Disco[]; especie: "cao" | "gato"; pets: PetNaClareira[]; alvoRef: React.RefObject<Destino | null> }) {
  const g = useRef<THREE.Group>(null);
  const [marcha, setMarcha] = useState<"Trote" | "Correr" | null>(null);
  // Parado por um tempo, o avatar senta ou deita sozinho, alternando.
  const [pausa, setPausa] = useState<Acao | null>(null);
  const parado = useRef(0);
  const pausas = useRef(0);
  const correr = useRef(false);
  const giro = useRef(Math.PI);
  const caminho = useRef<Posicao[]>([]);
  const teclas = useRef(new Set<string>());
  const etapas = useRef(TAXAS.map(() => new THREE.Vector3(...inicio)));
  const [perto, setPerto] = useState<string | null>(null);
  const [porta, setPorta] = useState<number | null>(null);
  const mira = useMemo(() => new THREE.Vector3(), []);
  const angulo = useRef(0);
  const afastamento = useRef(1);
  const escolhido = useRef<string | null>(null);
  const { bichos, objetos } = useMemo(() => {
    const animais = pets.map(pet => ({ ...pet, corpo: corpoPet(pet) }));
    return {
      bichos: animais.map(a => ({ ...a, vizinhos: animais.filter(b => a !== b).map(b => b.corpo.centro) })),
      objetos: [...fixos, ...animais.flatMap(a => a.corpo.discos)],
    };
  }, [pets, fixos]);

  useEffect(() => {
    const mapa: Record<string, string> = { KeyW: "f", ArrowUp: "f", KeyS: "t", ArrowDown: "t", KeyA: "e", ArrowLeft: "e", KeyD: "d", ArrowRight: "d" };
    const limpar = () => {
      teclas.current.clear();
      correr.current = false;
    };
    const baixo = (e: KeyboardEvent) => {
      if (e.key === "Shift") correr.current = true;
      if (!mapa[e.code] || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      teclas.current.add(mapa[e.code]);
      escolhido.current = null;
      caminho.current = [];
      alvoRef.current = null;
    };
    addEventListener("blur", limpar);
    const cima = (e: KeyboardEvent) => {
      if (e.key === "Shift") correr.current = false;
      if (mapa[e.code]) teclas.current.delete(mapa[e.code]);
    };
    etapas.current.forEach((v) => v.copy(g.current!.position));
    addEventListener("keydown", baixo);
    addEventListener("keyup", cima);
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __avatar: g.current }); // para o reanimate medir a câmera
    return () => {
      removeEventListener("blur", limpar);
      removeEventListener("keydown", baixo);
      removeEventListener("keyup", cima);
    };
  }, [alvoRef]);

  useFrame(({ size, camera }, dtBruto) => {
    const dt = Math.min(dtBruto, 0.1);
    const p = g.current!.position;
    const raio = RAIO_AVATAR[especie];
    const k = teclas.current, j = joystick.current;
    const manual = k.size > 0 || j.x !== 0 || j.y !== 0;
    if (j.x || j.y) {
      escolhido.current = null;
      caminho.current = [];
    }
    if (alvoRef.current) {
      escolhido.current = manual ? null : alvoRef.current.slug ?? null;
      caminho.current = manual ? [] : rota(p, alvoRef.current, raio, objetos);
      alvoRef.current = null;
    }
    // Joystick empurrado até a borda corre, como o Shift.
    const corre = correr.current || Math.hypot(j.x, j.y) > 0.92;
    const alvo = caminho.current[0];
    // As teclas andam em relação à câmera: W é sempre "para a frente da tela".
    const suave = 1 - Math.exp(-14 * dt);
    angulo.current += (orbita.current.giro - angulo.current) * suave;
    afastamento.current += (orbita.current.zoom - afastamento.current) * suave;
    const o = angulo.current, zoom = afastamento.current;
    const [tx, tz] = j.x || j.y ? girar(j.x, j.y, o) : girar(Number(k.has("d")) - Number(k.has("e")), Number(k.has("t")) - Number(k.has("f")), o);
    const dx = alvo ? alvo.x - p.x : tx;
    const dz = alvo ? alvo.z - p.z : tz;
    const distancia = Math.hypot(dx, dz);
    let andando = false;
    if (distancia > 0.001) {
      const passo = Math.min(1, VELOCIDADES[especie][corre ? "Correr" : "Trote"] * dt / distancia);
      const destino = mover(p, dx * passo, dz * passo, raio, objetos);
      const mx = destino.x - p.x, mz = destino.z - p.z;
      andando = Math.hypot(mx, mz) > 0.00001;
      if (andando) p.set(destino.x, piso(destino.x, destino.z), destino.z);
      else if (dt > 0) caminho.current = [];
      const ang = andando ? Math.atan2(mx, mz) : Math.atan2(dx, dz);
      giro.current += Math.atan2(Math.sin(ang - giro.current), Math.cos(ang - giro.current)) * (1 - Math.exp(-12 * dt));
    }
    if (alvo && Math.hypot(alvo.x - p.x, alvo.z - p.z) <= 0.001) caminho.current.shift();
    g.current!.quaternion.copy(orientarNoPiso(p.x, p.z, especie === "cao" ? 0.26 : 0.15, giro.current));
    const apoio = especie === "cao" ? 0.22 : 0.12;
    pressao.uniformes.uPisada.value.set(p.x, p.z, Math.sin(giro.current) * apoio, Math.cos(giro.current) * apoio);
    const agora = andando ? (corre ? "Correr" : "Trote") : null;
    if (agora !== marcha) setMarcha(agora);
    parado.current = andando ? 0 : parado.current + dt;
    if (andando && pausa) setPausa(null);
    else if (!andando && !pausa && parado.current > 7) setPausa(["Sentar", "Descansar"][pausas.current++ % 2] as Acao);

    // câmera do Parikrama: inércias em cascata, cada etapa persegue a anterior
    let fonte = p;
    etapas.current.forEach((v, i) => {
      for (const e of ["x", "y", "z"] as const) v[e] = amortecer(v[e], fonte[e], TAXAS[i], dt);
      fonte = v;
    });
    // No celular, enquadre também a guia na chegada. Ao sair da trilha,
    // o centro volta gradualmente para o companheiro.
    const centro = mira.copy(fonte);
    const estreita = 1 - THREE.MathUtils.smoothstep(size.width / size.height, 0.48, 0.85);
    const [xTrilha, zTrilha] = INICIOS.trilha;
    const naTrilha = 1 - THREE.MathUtils.smoothstep(Math.hypot(p.x - xTrilha, p.z - zTrilha), 0, 3);
    centro.x += (GUIA.x - xTrilha) * 0.4 * estreita * naTrilha * Math.min(1, zoom);
    // Em telas estreitas, limite a defasagem lateral para o avatar continuar no quadro.
    const margem = 1.5 * size.width / size.height;
    const [lx, lz] = girar(1, 0, o);
    const lateral = (centro.x - p.x) * lx + (centro.z - p.z) * lz;
    const excesso = lateral - THREE.MathUtils.clamp(lateral, -margem, margem);
    centro.x -= lx * excesso;
    centro.z -= lz * excesso;
    // Enquadre a fachada na chegada, inclusive no celular. Ao sair do
    // portão, a câmera volta gradualmente à distância normal do passeio.
    const chegada = 1 - THREE.MathUtils.smoothstep(Math.hypot(centro.x, centro.z - INICIOS.vale[1]), 0, 5);
    const distanciaInicial = Math.max(6.7, 10.3 * size.height / size.width - 7.3);
    const recuo = THREE.MathUtils.lerp(OFFSET.z, distanciaInicial, chegada);
    const [ox, oz] = girar(OFFSET.x * zoom, recuo * zoom, o);
    camera.position.set(centro.x + ox, centro.y + OFFSET.y * (recuo / OFFSET.z) * zoom, centro.z + oz);
    // Na descida do morro do moinho a crista pode ocultar o animal mesmo com a
    // câmera acima do chão. Confira a linha de visão até o dorso.
    const dorso = p.y + (especie === "cao" ? .32 : .16);
    pressao.visitante.value.set(p.x, dorso, p.z);
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const solo = piso(p.x + (camera.position.x - p.x) * t, p.z + (camera.position.z - p.z) * t);
      camera.position.y = Math.max(camera.position.y, dorso + (solo - dorso + .14) / t + .51);
    }
    const [mx, mz] = girar(MIRA.x, MIRA.z, o);
    const alturaMira = MIRA.y + 0.6 * chegada;
    camera.lookAt(centro.x + mx, centro.y + alturaMira * Math.min(1, zoom), centro.z + mz);

    let maisPerto = null, limite = 2.2;
    for (const pet of bichos) {
      const { x, z } = pet.corpo.centro;
      const d = Math.hypot(x - p.x, z - p.z);
      if (pet.slug === escolhido.current && d < 2.2) {
        maisPerto = pet.slug;
        break;
      }
      if (d < limite) {
        maisPerto = pet.slug;
        limite = d;
      }
    }
    if (!caminho.current.length && maisPerto !== escolhido.current) escolhido.current = null;
    if (maisPerto !== perto) setPerto(maisPerto);
    let naPorta: number | null = null, maisPerta = 2.2;
    PORTAS.forEach((c, i) => {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < maisPerta) [naPorta, maisPerta] = [i, d];
    });
    if (naPorta !== porta) setPorta(naPorta);
  }, -1);

  return (
    <>
      <group ref={g} rotation-y={Math.PI} position={inicio}>
        <Animal terreno pressao={pressao} porte="M" especie={especie} pelagem={PELAGEM_AVATAR[especie]} acao={marcha ?? pausa ?? "Idle"} velocidade={VELOCIDADES[especie][marcha ?? "Trote"]}
          aoTerminar={() => {
            parado.current = 0;
            setPausa(null);
          }} />
      </group>
      {porta !== null && (
        <Html key={porta} position={[PORTAS[porta].cartao[0], piso(...PORTAS[porta].cartao) + 0.2, PORTAS[porta].cartao[1]]} zIndexRange={[10, 0]}>
          <div className="-translate-x-1/2 -translate-y-full"><CartaoCasa {...PORTAS[porta]} /></div>
        </Html>
      )}
      {bichos.map((a) => (
        <Bicho key={a.slug} pet={a} vizinhos={a.vizinhos} avatar={g} escolhido={escolhido} perto={a.slug === perto || a.slug === aberto}
          aberto={a.slug === aberto} abrir={(el) => abrir(a, el)}
          aproximar={() => {
            const p = g.current!.position, pet = a.corpo.centro;
            const giro = Math.atan2(p.x - pet.x, p.z - pet.z);
            const [x, z] = pontoDeEncontro(pet.x, pet.z, giro);
            alvoRef.current = { x, z, slug: a.slug };
          }}
        />
      ))}
    </>
  );
}

function Relogio() {
  useFrame((_, dt) => (tempo.value += Math.min(dt, 0.1)));
  return null;
}

const LINKS_HUD = [
  { href: "/", rotulo: "Pets" },
  { href: "/lar-temporario", rotulo: "Lar temporário" },
  { href: "/doar", rotulo: "Doar" },
];

export type MundoProps = {
  pets: PetNoMapa[];
  especie?: "cao" | "gato";
  vista?: keyof typeof INICIOS;
  aoProgresso?: (porcentagem: number) => void;
  aoPronto?: () => void;
  trocarEspecie?: (especie: "cao" | "gato") => void;
  /** Verdadeiro quando o visitante já escolheu o companheiro e a cena está pronta. */
  boasVindas?: boolean;
};

const NOME_GUIA = "Júlia";
const FALAS = [
  `Oi! Eu sou a ${NOME_GUIA}, a guia deste quintal. Que bom que você chegou!`,
  "Todos os bichinhos que você vai encontrar por aqui estão esperando por um lar de verdade.",
  "Chegue pertinho de um pet e toque no card dele para conhecer a história. Se o coração apertar, é só pedir para adotar!",
  "As portas das casas, os galinheiros e o catavento também levam a lugares especiais: lar temporário, doações e finais felizes. Boa exploração!",
] as const;

// A guia recebe o visitante no começo da trilha. Tocar nela repete a conversa.
function Guia({ falando, falar }: { falando: boolean; falar: () => void }) {
  const { scene, animations } = useGLTF(MODELO_GUIA);
  const modelo = useMemo(() => {
    const copia = cloneSkeleton(scene);
    // O GLB traz os dois figurinos no mesmo esqueleto. Aqui ela usa o vestido.
    copia.getObjectByName("Short")!.visible = false;
    copia.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    return copia;
  }, [scene]);
  const { actions, mixer } = useAnimations(animations, modelo);
  useEffect(() => {
    const idle = actions.Idle!, aceno = actions.Wave!;
    idle.play();
    const voltar = (e: { action: THREE.AnimationAction }) => {
      if (e.action === aceno) idle.reset().play().crossFadeFrom(aceno, TRANSICAO, false);
    };
    mixer.addEventListener("finished", voltar);
    return () => mixer.removeEventListener("finished", voltar);
  }, [actions, mixer]);
  useEffect(() => {
    const aceno = actions.Wave!;
    if (!falando || aceno.isRunning()) return;
    actions.Idle!.fadeOut(TRANSICAO);
    tocar(aceno, true);
  }, [actions, falando]);

  return (
    <group position={[GUIA.x, piso(GUIA.x, GUIA.z), GUIA.z]} quaternion={orientarNoPiso(GUIA.x, GUIA.z, 0.22, GUIA.giro)}
      onClick={(e) => { e.stopPropagation(); falar(); }}>
      {/* O quadril já gira cerca de 30° no GLB. Compense para o aceno ficar de frente para a trilha. */}
      <primitive object={modelo} rotation-y={-Math.PI / 6} />
      {!falando && (
        <Html position={[0, 1.96, 0]} center zIndexRange={[10, 0]}>
          <button type="button" onClick={falar} aria-label={`Conversar com a ${NOME_GUIA}`}
            className="animate-bounce rounded-full border-[3px] border-folha-escura bg-white px-2.5 py-0.5 font-heading text-lg leading-none text-folha-escura shadow-md focus-visible:ring-3 focus-visible:ring-caramelo focus-visible:outline-none">
            …
          </button>
        </Html>
      )}
    </group>
  );
}

// Avisa depois que o primeiro quadro completo foi desenhado (shaders já compilados).
function Pronto({ aoPronto }: { aoPronto?: () => void }) {
  const avisou = useRef(false);
  useFrame(() => {
    if (avisou.current) return;
    avisou.current = true;
    requestAnimationFrame(() => aoPronto?.());
  });
  return null;
}

export default function Mundo({ pets, especie = "cao", vista = "trilha", aoProgresso, aoPronto, trocarEspecie, boasVindas }: MundoProps) {
  // A conversa abre sozinha na chegada; depois, só tocando na guia.
  const [conversa, setConversa] = useState({ aberta: true, vez: 0 });
  const falando = !!boasVindas && conversa.aberta;
  // Assina a store direto: o progresso não re-renderiza a cena a cada arquivo.
  useEffect(() => {
    aoProgresso?.(useProgress.getState().progress);
    return useProgress.subscribe((s) => aoProgresso?.(s.progress));
  }, [aoProgresso]);
  const [x, z] = INICIOS[vista];
  const inicio: [number, number, number] = [x, piso(x, z), z];
  const noMapa = useMemo(() => {
    const vagas = vagasDoCercado(pets.length || FIGURANTES.length);
    const reais: PetNaClareira[] = pets.map((pet, i) => {
      const [x, z, giro] = vagas[i];
      return { ...pet, x, z, giro };
    });
    // Sem pets de verdade, os figurantes ocupam o cercado; com eles, passeiam longe.
    const figurantes = FIGURANTES.map((f, i) => {
      const [x, z, giro] = pets.length ? LONGE_DO_CERCADO[i] : vagas[i];
      return { ...f, x, z, giro, vez: i };
    });
    return [...reais, ...figurantes];
  }, [pets]);
  const alvoRef = useRef<Destino | null>(null);
  const joystick = useRef({ x: 0, y: 0 });
  const { orbita, controles } = useOrbita();
  const fixos = useMemo(() => obstaculosFixos(), []);
  const pressao = useMemo(() => criarPressao(fixos), [fixos]);
  useEffect(() => pressao.liberar, [pressao]);
  const terreno = useMemo(() => criarTerreno(), []);
  useEffect(() => () => terreno.mapa.dispose(), [terreno]);
  const [historia, setHistoria] = useState<{ pet: PetNoMapa; origem: HTMLElement } | null>(null);
  const [saindo, setSaindo] = useState(false);
  const focado = historia !== null && !saindo;
  // HUD some em 180 ms ao abrir e volta em 500 ms ao fechar, como na referência.
  const hud = cn("transition-opacity", focado ? "pointer-events-none opacity-0 delay-100 duration-180" : "duration-500");

  return (
    <>
    <div className="relative h-full w-full touch-none bg-[#b3def4]" {...controles}>
      <Canvas
        style={{
          filter: focado ? "blur(7px)" : "none",
          transition: focado ? "filter 600ms ease-out 220ms" : "filter 300ms ease-in 550ms",
        }}
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{ fov: 60, near: 0.08, far: 2000, position: [x, inicio[1] + OFFSET.y, z + OFFSET.z] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.64;
        }}
      >
        <fogExp2 attach="fog" args={[BRUMA, 0.0063]} />
        <hemisphereLight args={[new THREE.Color().setRGB(0.74, 0.87, 1), new THREE.Color().setRGB(0.42, 0.36, 0.24), 1.87]} />
        {/* Luz refletida no terreiro ilumina os vãos abertos, de costas para o sol. */}
        <directionalLight color="#ffe6ce" intensity={1.65} position={[4, 3, 9]} />
        <directionalLight
          castShadow
          color={COR_SOL}
          intensity={8.65}
          position={SOL.clone().multiplyScalar(120)}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.000025}
          shadow-normalBias={0.01}
          shadow-radius={0.6}
          shadow-camera-left={-RAIO}
          shadow-camera-right={RAIO}
          shadow-camera-top={RAIO}
          shadow-camera-bottom={-RAIO}
          shadow-camera-far={300}
        />
        <Relogio />
        <Chao terreno={terreno} pressao={pressao} tempo={tempo} aoClicar={(p) => (alvoRef.current = p.clone())} />
        <Suspense fallback={null}>
          <Construcoes pressao={pressao} />
          <Guia falando={falando} falar={() => setConversa((c) => ({ aberta: true, vez: c.vez + 1 }))} />
          <Natureza mapa={terreno.mapa} tempo={tempo} pressao={pressao} />
          <Avatar key={especie} aberto={historia?.pet.slug ?? null} abrir={(pet, origem) => setHistoria({ pet, origem })} orbita={orbita} inicio={inicio} fixos={fixos} especie={especie} pets={noMapa} alvoRef={alvoRef} joystick={joystick} pressao={pressao} />
          <Pronto aoPronto={aoPronto} />
        </Suspense>
      </Canvas>
      <p hidden={!trocarEspecie || falando} className={cn(hud, "pointer-events-none fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] w-max max-w-[75%] text-center left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-4 py-2 text-sm text-white/90")}>
        Toque no chão para andar, num pet para conhecê-lo ou arraste para girar<span className="hidden sm:inline"> · role para aproximar · WASD ou setas</span>
      </p>
    </div>
    {falando && <Dialogo key={conversa.vez} nome={NOME_GUIA} falas={FALAS} aoFechar={() => setConversa((c) => ({ ...c, aberta: false }))} />}
    {trocarEspecie && !falando && (
      // Só em telas de toque, acima da dica do rodapé.
      <Joystick aoMover={(x, y) => (joystick.current = { x, y })} className={cn(hud, "fixed bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4.5rem)] right-5 z-10 hidden pointer-coarse:block")} />
    )}
    {/* HUD fora do contêiner que gira a câmera: clicar nele não arrasta a cena. Só depois da escolha do companheiro. */}
    {trocarEspecie && (
    <header className={cn(hud, "fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 mx-auto flex max-w-5xl items-center gap-3 rounded-full border border-white/60 bg-white/75 py-1.5 pr-1.5 pl-4 shadow-sm backdrop-blur-md")}>
      <Link href="/" aria-label="Adote, página inicial" className="rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"><Marca /></Link>
      <p className="hidden text-sm text-muted-foreground md:block">
        {pets.length} {pets.length === 1 ? "pet esperando" : "pets esperando"}
      </p>
      <nav aria-label="Páginas" className="ml-auto hidden items-center sm:flex">
        {LINKS_HUD.map((l) => <Link key={l.href} href={l.href} className="rounded-full px-3 py-2 text-sm font-semibold hover:bg-black/5">{l.rotulo}</Link>)}
      </nav>
      <details className="relative ml-auto sm:hidden">
        <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full hover:bg-black/5" aria-label="Menu"><List className="size-5" /></summary>
        <nav aria-label="Páginas" className="absolute top-full right-0 mt-2 grid min-w-44 rounded-2xl bg-white p-2 shadow-lg">
          {LINKS_HUD.map((l) => <Link key={l.href} href={l.href} className="rounded-xl px-3 py-2 font-semibold hover:bg-black/5">{l.rotulo}</Link>)}
        </nav>
      </details>
      <button type="button" onClick={() => trocarEspecie(especie === "cao" ? "gato" : "cao")}
        aria-label={especie === "cao" ? "Passear com o gato" : "Passear com o cachorro"} title={especie === "cao" ? "Passear com o gato" : "Passear com o cachorro"}
        className="grid size-10 place-items-center rounded-full bg-caramelo text-white shadow-sm hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        {especie === "cao" ? <Cat weight="fill" className="size-5" /> : <Dog weight="fill" className="size-5" />}
      </button>
    </header>
    )}
    {/* Fora do contêiner que gira/aproxima: rolar e tocar no quadro não mexem na câmera. */}
    {historia && (
      <HistoriaPet
        pet={historia.pet}
        origem={historia.origem}
        aoSair={() => setSaindo(true)}
        aoFechar={() => { setHistoria(null); setSaindo(false); }}
      />
    )}
    </>
  );
}
