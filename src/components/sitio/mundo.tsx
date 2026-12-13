"use client";

import { Html, useAnimations, useFBX, useProgress } from "@react-three/drei";
import { Canvas, createPortal, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGroups } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { TAXAS, amortecer } from "./seguir";
import { CartaoNoMundo, HistoriaPet } from "./cartao";
import type { AnimalPublico } from "@/lib/publico";
import { cn } from "@/lib/utils";
import { girar, useOrbita, type Orbita } from "./orbita";
import { medidasPet } from "./escala";
import { mover, obstaculos, RAIO_AVATAR, rota, type Disco, type Posicao } from "./colisao";
import { criarPressao, type Pressao } from "./pressao";
import { Chao } from "./chao";
import { Natureza } from "./natureza";
import { Construcoes } from "./construcoes";
import { BRUMA, COR_SOL, SOL } from "./atmosfera";
import { INICIOS, RAIO, VAGAS, orientarNoPiso, piso, pontoDeEncontro } from "./terreno";

export type PetNoMapa = { slug: string; perfil?: string; nome: string; especie: "cao" | "gato"; porte: "P" | "M" | "G"; foto: string | null; animal?: AnimalPublico };

// Câmera na escala de um pet, com o mesmo ângulo e a mesma inércia.
const OFFSET = new THREE.Vector3(0, 1.8, 4.6);
const MIRA = new THREE.Vector3(0, 0.84, -2.2);
const VELOCIDADE = { cao: 1.4, gato: 0.83 }; // metros por segundo

const tempo = { value: 0 };

// Quaternius Animal Pack Vol.2: FBX olhando para +X, clipes Idle e Walking
const ANIMAIS = { cao: "/modelos/animais/Dog.fbx", gato: "/modelos/animais/Cat.fbx" };
const ARMATURA = { cao: "DogArmature|", gato: "CatArmature|" };
const PELAGENS = { cao: ["#b08a5f", "#3b2f28", "#d9c3a0", "#8a6a4f", "#efe4d2"], gato: ["#8a8178", "#2e2a28", "#d98f4e", "#bdb3a6"] };
const FIXAS: Record<string, string> = { White: "#f1ede6", Pink: "#e8a3ae" }; // partes do gato que não mudam com a pelagem

function Animal({ especie, porte, cor, pressao, andando = false, fase = 0 }: { especie: PetNoMapa["especie"]; porte: PetNoMapa["porte"]; cor: string; pressao?: Pressao; andando?: boolean; fase?: number }) {
  const { escala, x, y, passada } = medidasPet(especie, porte);
  const fbx = useFBX(ANIMAIS[especie]);
  const copia = useMemo(() => {
    const c = cloneSkeleton(fbx);
    c.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      // O FBX do gato intercala 72 grupos para apenas três materiais.
      if (Array.isArray(m.material) && m.geometry.groups.length > m.material.length) {
        m.geometry = mergeGroups(m.geometry.clone());
      }
      const pintar = (mt: THREE.Material) => new THREE.MeshStandardMaterial({ name: mt.name, color: FIXAS[mt.name] ?? cor, roughness: 0.85 });
      m.material = Array.isArray(m.material) ? m.material.map(pintar) : pintar(m.material);
    });
    return c;
  }, [fbx, cor]);
  const { actions } = useAnimations(fbx.animations, copia);
  useEffect(() => {
    const acao = actions[ARMATURA[especie] + (andando ? "Walking" : "Idle")];
    if (!acao) return;
    acao.reset().fadeIn(0.2).play();
    // Um ciclo cobre uma passada. Assim as patas acompanham a velocidade no mapa.
    acao.setEffectiveTimeScale(andando ? VELOCIDADE[especie] * acao.getClip().duration / passada : 0.8 + fase * 0.25);
    return () => void acao.fadeOut(0.2);
  }, [actions, especie, andando, fase, passada]);
  // Os controladores IK acompanham cada pata depois que o mixer aplica o clipe.
  const patas = useMemo(() => pressao
    ? ["IKFrontLeft", "IKFrontRight", "IKBackLeft", "IKBackRight"]
      .map(nome => copia.getObjectByName(nome)).filter(p => p !== undefined)
    : [], [copia, pressao]);
  useFrame((_, dt) => pressao?.atualizar(dt, patas, especie));

  // Bone002 acompanha o pescoço nos dois clipes do Quaternius.
  const pescoco = pressao && copia.getObjectByName("Bone002");
  return (
    <>
      <primitive object={copia} scale={escala} position={[x, y, 0]} rotation-y={-Math.PI / 2} />
      {pescoco && createPortal(
        <mesh position-y={0.52} rotation-x={Math.PI / 2}>
          <torusGeometry args={[especie === "cao" ? 0.57 : 0.46, 0.12, 6, 16]} />
          <meshStandardMaterial color="#ed4626" roughness={0.7} />
        </mesh>,
        pescoco,
      )}
    </>
  );
}

function pelagem(especie: "cao" | "gato", slug: string) {
  const lista = PELAGENS[especie];
  return lista[[...slug].reduce((h, ch) => h + ch.charCodeAt(0), 0) % lista.length];
}

function Bicho({ pet, x, z, perto, aproximar, aberto, abrir }: { aproximar: () => void; pet: PetNoMapa & { giro: number }; x: number; z: number; perto: boolean; aberto: boolean; abrir: (el: HTMLElement) => void }) {
  const { altura } = medidasPet(pet.especie, pet.porte);
  return (
    <group onClick={(e) => { e.stopPropagation(); aproximar(); }} position={[x, piso(x, z), z]} quaternion={orientarNoPiso(x, z, altura * 0.4, pet.giro)}>
      {/* Uma área de toque mínima sem aumentar o modelo dos animais pequenos. */}
      <mesh visible={false} position-y={altura / 2}>
        <sphereGeometry args={[Math.max(0.27, altura / 2), 8, 6]} />
      </mesh>
      <Animal especie={pet.especie} porte={pet.porte} cor={pelagem(pet.especie, pet.slug)} fase={(x * 0.37) % 1.6} />
      {perto && (
        // O quadro fica em pé sobre o pet, apoiado pela base.
        <Html position={[0, altura + 0.15, 0]} zIndexRange={[10, 0]}>
          <div className="-translate-x-1/2 -translate-y-full">
            <CartaoNoMundo pet={pet} oculto={aberto} abrir={abrir} />
          </div>
        </Html>
      )}
    </group>
  );
}

function Avatar({ inicio, especie, pets, alvoRef, pressao, objetos, orbita, aberto, abrir }: { aberto: string | null; abrir: (pet: PetNoMapa, el: HTMLElement) => void; orbita: Orbita; inicio: [number, number, number]; pressao: Pressao; objetos: Disco[]; especie: "cao" | "gato"; pets: (PetNoMapa & { x: number; z: number; giro: number })[]; alvoRef: React.RefObject<THREE.Vector3 | null> }) {
  const g = useRef<THREE.Group>(null);
  const [andandoAgora, setAndando] = useState(false);
  const giro = useRef(Math.PI);
  const caminho = useRef<Posicao[]>([]);
  const teclas = useRef(new Set<string>());
  const etapas = useRef(TAXAS.map(() => new THREE.Vector3(...inicio)));
  const [perto, setPerto] = useState<string | null>(null);
  const mira = useMemo(() => new THREE.Vector3(), []);
  const angulo = useRef(0);
  const afastamento = useRef(1);

  useEffect(() => {
    const mapa: Record<string, string> = { KeyW: "f", ArrowUp: "f", KeyS: "t", ArrowDown: "t", KeyA: "e", ArrowLeft: "e", KeyD: "d", ArrowRight: "d" };
    const limpar = () => teclas.current.clear();
    const baixo = (e: KeyboardEvent) => {
      if (!mapa[e.code] || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      teclas.current.add(mapa[e.code]);
      caminho.current = [];
      alvoRef.current = null;
    };
    addEventListener("blur", limpar);
    const cima = (e: KeyboardEvent) => mapa[e.code] && teclas.current.delete(mapa[e.code]);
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
    const k = teclas.current;
    if (alvoRef.current) {
      caminho.current = k.size ? [] : rota(p, alvoRef.current, raio, objetos);
      alvoRef.current = null;
    }
    const alvo = caminho.current[0];
    // As teclas andam em relação à câmera: W é sempre "para a frente da tela".
    const suave = 1 - Math.exp(-14 * dt);
    angulo.current += (orbita.current.giro - angulo.current) * suave;
    afastamento.current += (orbita.current.zoom - afastamento.current) * suave;
    const o = angulo.current, zoom = afastamento.current;
    const [tx, tz] = girar(Number(k.has("d")) - Number(k.has("e")), Number(k.has("t")) - Number(k.has("f")), o);
    const dx = alvo ? alvo.x - p.x : tx;
    const dz = alvo ? alvo.z - p.z : tz;
    const distancia = Math.hypot(dx, dz);
    let andando = false;
    if (distancia > 0.001) {
      const passo = Math.min(1, VELOCIDADE[especie] * dt / distancia);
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
    if (andando !== andandoAgora) setAndando(andando);

    // câmera do Parikrama: inércias em cascata, cada etapa persegue a anterior
    let fonte = p;
    etapas.current.forEach((v, i) => {
      for (const e of ["x", "y", "z"] as const) v[e] = amortecer(v[e], fonte[e], TAXAS[i], dt);
      fonte = v;
    });
    // Em telas estreitas, limite a defasagem lateral para o avatar continuar no quadro.
    const margem = 1.5 * size.width / size.height;
    const [lx, lz] = girar(1, 0, o);
    const lateral = (fonte.x - p.x) * lx + (fonte.z - p.z) * lz;
    const excesso = lateral - THREE.MathUtils.clamp(lateral, -margem, margem);
    const centro = mira.set(fonte.x - lx * excesso, fonte.y, fonte.z - lz * excesso);
    const [ox, oz] = girar(OFFSET.x * zoom, OFFSET.z * zoom, o);
    camera.position.set(centro.x + ox, centro.y + OFFSET.y * zoom, centro.z + oz);
    // Na descida do morro do moinho a crista pode ocultar o animal mesmo com a
    // câmera acima do chão. Confira a linha de visão até o dorso.
    const dorso = p.y + (especie === "cao" ? .32 : .16);
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const solo = piso(p.x + (camera.position.x - p.x) * t, p.z + (camera.position.z - p.z) * t);
      camera.position.y = Math.max(camera.position.y, dorso + (solo - dorso + .14) / t + .51);
    }
    const [mx, mz] = girar(MIRA.x, MIRA.z, o);
    camera.lookAt(centro.x + mx, centro.y + MIRA.y, centro.z + mz);

    let maisPerto = null, limite = 2.9; // o encontro é do lado de fora da cerca
    for (const pet of pets) {
      const d = Math.hypot(pet.x - p.x, pet.z - p.z);
      if (d < limite) {
        maisPerto = pet.slug;
        limite = d;
      }
    }
    if (maisPerto !== perto) setPerto(maisPerto);
  }, -1);

  return (
    <>
      <group ref={g} rotation-y={Math.PI} position={inicio}>
        <Animal pressao={pressao} porte="M" especie={especie} cor={especie === "gato" ? "#e8dccb" : "#be7439"} andando={andandoAgora} />
      </group>
      {pets.map((a) => (
        <Bicho key={a.slug} pet={a} x={a.x} z={a.z} perto={a.slug === perto || a.slug === aberto}
          aberto={a.slug === aberto} abrir={(el) => abrir(a, el)}
          aproximar={() => {
            const [x, z] = pontoDeEncontro(a.x, a.z, a.giro);
            alvoRef.current = new THREE.Vector3(x, 0, z);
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

export type MundoProps = {
  pets: PetNoMapa[];
  especie?: "cao" | "gato";
  vista?: keyof typeof INICIOS;
  aoProgresso?: (porcentagem: number) => void;
  aoPronto?: () => void;
};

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

export default function Mundo({ pets, especie = "cao", vista = "vale", aoProgresso, aoPronto }: MundoProps) {
  // Assina a store direto: o progresso não re-renderiza a cena a cada arquivo.
  useEffect(() => {
    aoProgresso?.(useProgress.getState().progress);
    return useProgress.subscribe((s) => aoProgresso?.(s.progress));
  }, [aoProgresso]);
  const [x, z] = INICIOS[vista];
  const inicio: [number, number, number] = [x, piso(x, z), z];
  // vagas por espécie, na ordem em que os pets chegam; o resto fica só na lista
  const { noMapa, sobra } = useMemo(() => {
    const usadas = { cao: 0, gato: 0 };
    const noMapa: (PetNoMapa & { x: number; z: number; giro: number })[] = [];
    for (const p of pets) {
      const vaga = VAGAS[p.especie][usadas[p.especie]++];
      if (vaga) noMapa.push({ ...p, x: vaga[0], z: vaga[1], giro: vaga[2] });
    }
    return { noMapa, sobra: pets.length - noMapa.length };
  }, [pets]);
  const alvoRef = useRef<THREE.Vector3 | null>(null);
  const { orbita, controles } = useOrbita();
  const objetos = useMemo(() => obstaculos(noMapa), [noMapa]);
  const pressao = useMemo(() => criarPressao(objetos), [objetos]);
  useEffect(() => pressao.liberar, [pressao]);
  const [historia, setHistoria] = useState<{ pet: PetNoMapa; origem: HTMLElement } | null>(null);
  const [saindo, setSaindo] = useState(false);
  const focado = historia !== null && !saindo;
  // HUD some em 180 ms ao abrir e volta em 500 ms ao fechar, como na referência.
  const hud = cn("transition-opacity", focado ? "opacity-0 delay-100 duration-180" : "duration-500");

  return (
    <>
    <div className="relative h-dvh w-full touch-none bg-[#b3def4]" {...controles}>
      <Canvas
        style={{
          filter: focado ? "blur(7px)" : "none",
          transition: focado ? "filter 600ms ease-out 220ms" : "filter 300ms ease-in 550ms",
        }}
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{ fov: 58, near: 0.08, far: 2000, position: [x, inicio[1] + OFFSET.y, z + OFFSET.z] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.64;
        }}
      >
        <fogExp2 attach="fog" args={[BRUMA, 0.0063]} />
        <hemisphereLight args={[new THREE.Color().setRGB(0.74, 0.87, 1), new THREE.Color().setRGB(0.42, 0.36, 0.24), 1.87]} />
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
        <Chao pressao={pressao} tempo={tempo} aoClicar={(p) => (alvoRef.current = p.clone())} />
        <Suspense fallback={null}>
          <Construcoes pressao={pressao} />
          <Natureza tempo={tempo} pressao={pressao} />
          <Avatar key={especie} aberto={historia?.pet.slug ?? null} abrir={(pet, origem) => setHistoria({ pet, origem })} orbita={orbita} inicio={inicio} objetos={objetos} especie={especie} pets={noMapa} alvoRef={alvoRef} pressao={pressao} />
          <Pronto aoPronto={aoPronto} />
        </Suspense>
      </Canvas>
      {sobra > 0 && (
        <p className={cn(hud, "absolute top-4 right-4 rounded-full bg-card/90 px-4 py-2 text-sm text-card-foreground")}>+{sobra} na lista</p>
      )}
      <p className={cn(hud, "pointer-events-none absolute bottom-5 w-max max-w-[75%] text-center left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-4 py-2 text-sm text-white/90")}>
        Toque no chão para andar, num pet para conhecê-lo ou arraste para girar<span className="hidden sm:inline"> · role para aproximar · WASD ou setas</span>
      </p>
    </div>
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
