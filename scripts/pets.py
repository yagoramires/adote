# Gera public/modelos/animais/{Dog,Cat}.glb a partir dos FBX do Quaternius (scripts/modelos):
# esqueleto e clipes do Quaternius vestidos com a malha gerada por IA (scripts/modelos/ia),
# olhos e focinho, e os clipes de comportamento dos pets.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/pets.py [-- previa validar]
# "previa" renderiza poses em /tmp/pets-previa. "validar" verifica interseções
# das pernas na malha deformada antes de gravar cada GLB.
import bmesh, bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = os.path.join(RAIZ, "public/modelos/animais")
OPCOES = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
FPS = 60

# Armadura (espaço da armadura): +X frente, +Z cima, -Y lado direito.
CORPO = {"raiz": "Bone", "coluna": "Bone.001", "pescoco": "Bone.002", "cabeca": "Bone.003"}
CAUDA = ["Bone.004", "Bone.005", "Bone.006", "Bone.007"]
PERNAS = {  # (coxa/ombro, canela/antebraço, pé)
    "DE": ["Bone.017", "Bone.018", "Bone.019"], "DD": ["Bone.014", "Bone.015", "Bone.016"],
    "TE": ["Bone.008", "Bone.009", "Bone.010"], "TD": ["Bone.011", "Bone.012", "Bone.013"],
}


# ---------- poses ----------
# Uma pose é um dict: "raiz"/"coluna"/"pescoco"/"cabeca" -> (p, r, y) em graus
# (p: frente para cima, r: rolagem, y: vira para a esquerda), "loc" -> (dx, dy, dz)
# da raiz e "cauda" -> (p, y) em cada osso. Os alvos de cada pata são deltas
# (avanço, elevação, inclinação do pé, abertura lateral) no espaço do chão.
# "rolagem" gira o corpo já articulado; "voo" é a altura livre durante um salto.
# Tudo é relativo ao primeiro quadro do Idle.

def rot(p=0, r=0, y=0):
    return (Matrix.Rotation(math.radians(y), 3, "Z") @ Matrix.Rotation(math.radians(-p), 3, "Y")
            @ Matrix.Rotation(math.radians(r), 3, "X"))

def misturar(A, B, w):
    out = {}
    for k in A.keys() | B.keys():
        zeros = (0,) * len(A.get(k) or B[k])
        out[k] = tuple(x + (y - x) * w for x, y in zip(A.get(k, zeros), B.get(k, zeros)))
    return out

def somar(A, B):
    out = dict(A)
    for k, delta in B.items():
        out[k] = tuple(x + y for x, y in zip(A.get(k, (0,) * len(delta)), delta))
    return out

def suave(w):
    return w * w * (3 - 2 * w)

def trilha(t, chaves):
    """chaves: [(tempo, pose)], interpoladas com easing."""
    if t <= chaves[0][0]: return chaves[0][1]
    for (t0, a), (t1, b) in zip(chaves, chaves[1:]):
        if t <= t1: return misturar(a, b, suave((t - t0) / (t1 - t0)))
    return chaves[-1][1]


class Pele:
    """Mede a superfície que o Three.js desenha, inclusive dedos, orelhas e cauda."""
    def __init__(self, mesh, arm, rest):
        self.nomes = list(rest)
        self.apoios = np.zeros(len(mesh.data.vertices), dtype=bool)
        local = arm.matrix_world.inverted() @ mesh.matrix_world
        # Pré-calcula os vértices no espaço de cada osso. O GLB exporta os
        # quatro pesos mais fortes normalizados, mesmo em dobras com 5+ pesos.
        inversas = [m.inverted() @ local for m in rest.values()]
        self.pontos = np.zeros((len(rest), 4, len(mesh.data.vertices)))
        for v in mesh.data.vertices:
            grupos = sorted(v.groups, key=lambda g: -g.weight)[:4]
            total = sum(g.weight for g in grupos)
            for g in grupos:
                i = self.nomes.index(mesh.vertex_groups[g.group].name)
                ponto = (inversas[i] @ v.co).to_4d()
                self.pontos[i, :, v.index] = ponto * (g.weight / total)

        if "validar" in OPCOES:
            mesh.data.calc_loop_triangles()
            self.faces = [tuple(f.vertices) for f in mesh.data.loop_triangles]
            membros = {n for perna in PERNAS.values() for n in perna}
            dominantes = self.pontos[:, 3, :].argmax(axis=0)
            self.pernas = {i for i, n in enumerate(dominantes) if self.nomes[n] in membros}

    def validar(self, M, clipe, tempo):
        matrizes = np.array([M[n] for n in self.nomes])
        vertices = np.einsum("imj,ijk->km", matrizes[:, :3, :], self.pontos)
        arvore = BVHTree.FromPolygons(vertices.tolist(), self.faces, all_triangles=True)
        for i, j in arvore.overlap(arvore):
            if i >= j:
                continue
            a, b = self.faces[i], self.faces[j]
            # Faces vizinhas se tocam na dobra. Olhos e nariz também são embutidos.
            if set(a).isdisjoint(b) and not self.pernas.isdisjoint(a + b):
                raise ValueError(f"{clipe} em {tempo:.3f}s: interseção nas faces {i} e {j}")

    def base(self, M):
        alturas = np.array([M[n][2] for n in self.nomes])
        z = np.einsum("ij,ijk->k", alturas, self.pontos)
        base = z.min()
        self.apoios |= z <= base + 0.018
        return base


class Rig:
    def __init__(self, arm, mesh):
        self.arm = arm
        self.bones = sorted((b for b in arm.data.bones if not b.name.startswith("IK") and not b.name.endswith("_end")), key=lambda b: len(b.parent_recursive))
        self.rest = {b.name: b.matrix_local.copy() for b in self.bones}
        self.pai = {b.name: (b.parent.name if b.parent else None) for b in self.bones}
        arm.animation_data.action = bpy.data.actions["Idle"]
        bpy.context.scene.frame_set(1)
        self.base = {b.name: arm.pose.bones[b.name].matrix_basis.copy() for b in self.bones}
        self.neutra = {b.name: arm.pose.bones[b.name].matrix.copy() for b in self.bones}
        self.pele = Pele(mesh, arm, self.rest)
        self.perna_de = {o: k for k, v in PERNAS.items() for o in v}
        self.comp = {k: tuple(arm.data.bones[n].length for n in v[:2]) for k, v in PERNAS.items()}
        # Alvo de cada pata: o pulso / jarrete na pose de descanso da malha.
        def pulso(a, b):
            p = (arm.data.bones[PERNAS[a][2]].head_local + arm.data.bones[PERNAS[b][2]].head_local) / 2
            return p.x, p.z
        self.frente, self.tras = pulso("DE", "DD"), pulso("TE", "TD")
        arm.animation_data.action = None

    def herdado(self, nome, M):
        pai = self.pai[nome]
        rel = self.rest[nome] if pai is None else M[pai] @ self.rest[pai].inverted() @ self.rest[nome]
        return rel, rel @ self.base[nome]

    def avaliar(self, pose):
        # A rolagem desloca o corpo todo. Limita a parcela que estica as
        # pernas lateralmente e aplica o restante depois de resolver a IK.
        lateral = 0
        if "rolagem" in pose:
            dx, dy, dz = pose["loc"]
            lateral = dy - max(-0.84, min(0.84, dy))
            pose = {**pose, "loc": (dx, dy - lateral, dz)}
        M = {}
        for b in self.bones:
            n = b.name
            if n in M: continue
            if n in self.perna_de:
                k = self.perna_de[n]
                self.perna(M, k, pose.get(k, (0, 0, 0, 0)))
                continue
            _, H = self.herdado(n, M)
            parte = next((k for k, v in CORPO.items() if v == n), None)
            if parte:
                R = rot(*pose.get(parte, (0, 0, 0)))
            elif n in CAUDA:
                p, y = pose.get("cauda", (0, 0))
                # A cauda baixa do gato precisa levantar na raiz antes de dobrar a ponta.
                if p < 0 and self.arm.name == "CatArmature":
                    p *= 2.5 if n == CAUDA[0] else 0.5
                R = rot(p, 0, y)
            else:
                R = Matrix.Identity(3)
            cabeca = H.translation.copy()
            if parte == "raiz": cabeca += Vector(pose.get("loc", (0, 0, 0)))
            M[n] = Matrix.Translation(cabeca) @ (R @ H.to_3x3()).to_4x4()
        # Rolar é uma rotação rígida da pose inteira. Não inverter o eixo de
        # dobra de uma perna quando o animal fica de barriga para cima.
        if "rolagem" in pose:
            giro = rot(0, pose["rolagem"][0]).to_4x4()
            pivo = M["Bone"].translation
            giro = Matrix.Translation(pivo) @ giro @ Matrix.Translation(-pivo)
            giro.translation.y += lateral
            M = {n: giro @ m for n, m in M.items()}
        # Folga submilimétrica para a interpolação de rotações entre amostras.
        dz = pose.get("voo", (0,))[0] + 0.0025 - self.pele.base(M)
        for m in M.values():
            m.translation.z += dz
        return M

    def perna(self, M, k, alvo):
        """IK de dois segmentos com cotovelo para trás e joelho para fora."""
        a, b, c = PERNAS[k]
        frente = k[0] == "D"
        lado = 1 if k[1] == "E" else -1
        x, z = self.frente if frente else self.tras
        dx, dz, pe, abertura = alvo
        y = self.neutra[c].translation.y + lado * abertura
        H = self.herdado(a, M)[1].translation
        v = Vector((x + dx, y, z + dz)) - H
        eixo = v.normalized()
        L1, L2 = self.comp[k]
        # Uma pequena zona de desaceleração evita o estalo ao esticar a perna.
        limite = L1 + L2 - 0.06
        d = v.length
        if d > limite:
            d = limite + 0.06 * (1 - math.exp((limite - d) / 0.06))
        avancar = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
        afastar = math.sqrt(max(0, L1 * L1 - avancar * avancar))
        polo = Vector((-1, lado * 0.26, 0) if frente else (1, lado * 0.83, 0))
        dobra = (polo - eixo * polo.dot(eixo)).normalized()
        K = H + eixo * avancar + dobra * afastar
        T = H + eixo * d
        for n, ponto, direcao in ((a, H, K - H), (b, K, T - K), (c, T, rot(pe) @ Vector((1, 0, 0)))):
            base = self.neutra[n].to_3x3()
            giro = base.col[1].rotation_difference(direcao).to_matrix()
            M[n] = Matrix.Translation(ponto) @ (giro @ base).to_4x4()

    def gravar(self, nome, duracao, fn):
        act = bpy.data.actions.new(nome)
        act.use_fake_user = True
        self.arm.animation_data.action = act
        pbs = self.arm.pose.bones
        for f in range(round(duracao * FPS) + 1):
            M = self.avaliar(fn(f / FPS))
            if "validar" in OPCOES:
                self.pele.validar(M, nome, f / FPS)
            for b in self.bones:
                n = b.name
                rel, _ = self.herdado(n, M)
                B = rel.inverted() @ M[n]
                pb = pbs[n]
                pb.rotation_quaternion = B.to_quaternion()
                pb.keyframe_insert("rotation_quaternion", frame=f, group=n)
                if n == "Bone":
                    pb.location = B.to_translation()
                    pb.keyframe_insert("location", frame=f, group=n)
        self.arm.animation_data.action = None
        return act


# ---------- comportamentos ----------
def comportamentos(especie):
    gato = especie == "gato"
    def frente(*args):
        return {"DE": args, "DD": args}

    def tras(*args):
        return {"TE": args, "TD": args}

    def respira(t, f=0.3, a=0.8):
        return {"coluna": (a * math.sin(math.tau * f * t), 0, 0)}

    def abana(t, f=2.5, a=15):
        return {"cauda": (0, a * math.sin(math.tau * f * t))}

    EM_PE = {"loc": (0, 0, -0.045)}
    # Lombar inclinada e peito levemente curvado: o tronco fica ereto sem tirar
    # as patas da frente do chão (o tronco do modelo é longo para as pernas).
    inclina = 36 if gato else 38
    SENTADO = {"raiz": (inclina, 0, 0), "coluna": (-12, 0, 0), "loc": (-0.10, 0, -0.90 if gato else -1.21),
               "pescoco": (-4, 0, 0), "cabeca": (14 - inclina, 0, 0), "cauda": (-30, 4) if gato else (-16, 6),
               **frente(-0.14, 0, 0, 0.02), **tras(1.23 if gato else 1.1, 0, 0, 0.43 if gato else 0.41)}
    # Esfinge: antebraços estendidos no chão, cabeça erguida, traseiras dobradas de lado.
    # As traseiras ficam recolhidas junto ao corpo (abertura pequena), sem abrir em "sapo".
    ESFINGE = {"raiz": (4, 0, 0), "loc": (0.1, 0, -0.96 if gato else -1.07), "pescoco": (16, 0, 0), "cabeca": (-12, 0, 0),
               "cauda": (-11, 6) if gato else (-5, 10), **frente(1.25, 0, 0, 0.05),
               **tras(1.42 if gato else 1.47, 0, 0, 0.60 if gato else 0.42)}
    clipes = {}

    def idle(t):
        return somar(somar(EM_PE, respira(t, 0.25)), {
            "cabeca": (1.5 * math.sin(math.pi * t), 0, 6 * math.sin(math.pi * t / 2)),
            **abana(t, 0.5 if gato else 1.25, 7 if gato else 11),
        })
    clipes["Idle"] = (4, idle)

    def marcha(ciclo, passo, atrasos, apoio, alto, corpo, alto_tras=None):
        """Cada pata percorre o chão em velocidade constante durante `apoio` do ciclo
        e volta pelo ar no resto. `corpo(fase)` dá o balanço do tronco."""
        def fn(t):
            fase = t / ciclo
            pose = corpo(fase)
            for k, atraso in atrasos:
                u = (fase - atraso) % 1
                x, h, pe = (apoio / 2 - u) * passo, 0, 0
                if u > apoio:
                    w = (u - apoio) / (1 - apoio)
                    x += passo * suave(w)
                    h = math.sin(math.pi * w) ** 2
                    pe = -23 * h * math.sin(math.tau * w)
                elevar = alto if k[0] == "D" or alto_tras is None else alto_tras
                # No trote e no galope as traseiras passam por fora das dianteiras.
                abertura = 0.035 * h + (0.26 if k[0] == "T" and ciclo <= 1.0 else 0)
                pose[k] = (x + (0.25 if k[0] == "T" else 0.04), elevar * h, pe, abertura)
            return pose
        return fn

    # Caminhada de quatro tempos: a traseira sai antes da dianteira do mesmo lado.
    def corpo_andar(fase):
        balanço = math.sin(math.tau * fase)
        return {"loc": (0, 0.045 * balanço, -0.20 - 0.045 * math.cos(2 * math.tau * fase)),
                "coluna": (0, 0, -2 * balanço), "cabeca": (2 * math.sin(2 * math.tau * fase), 0, 2 * balanço),
                **abana(fase * 1.5, 1 / 1.5, 5 if gato else 9)}
    PASSOS = {"Walking": 2.65 if gato else 2.85, "Trote": 3.8 if gato else 4.0, "Correr": 4.9 if gato else 5.1}
    clipes["Walking"] = (1.5, marcha(1.5, PASSOS["Walking"], (("TE", 0), ("DE", 0.21), ("TD", 0.5), ("DD", 0.71)), 0.54, 0.30, corpo_andar))

    # Trote: pares diagonais tocam juntos, com dois quiques do tronco por ciclo.
    def corpo_trote(fase):
        return {"loc": (0, 0.02 * math.sin(math.tau * fase), -0.26 - 0.06 * math.cos(2 * math.tau * fase)),
                "pescoco": (4, 0, 0), "cabeca": (-4 + 2.5 * math.sin(2 * math.tau * fase), 0, 0),
                "cauda": (-14 if not gato else 4, 8 * math.sin(math.tau * fase))}
    clipes["Trote"] = (0.9, marcha(0.9, PASSOS["Trote"], (("TE", 0), ("DD", 0.02), ("TD", 0.5), ("DE", 0.52)), 0.48, 0.42, corpo_trote))

    # Galope: as traseiras empurram juntas e o dorso alterna flexão e extensão.
    def corpo_galope(fase):
        onda = math.sin(math.tau * fase)
        return {"loc": (0, 0, -0.26 + 0.07 * onda), "raiz": (4 * onda, 0, 0), "coluna": (-9 * math.sin(math.tau * (fase - 0.2)), 0, 0),
                "pescoco": (8 - 5 * onda, 0, 0), "cabeca": (-6 + 4 * onda, 0, 0), "cauda": (-6 + 10 * onda, 0)}
    clipes["Correr"] = (1.0, marcha(1.0, PASSOS["Correr"], (("TE", 0), ("TD", 0.1), ("DE", 0.48), ("DD", 0.58)), 0.32, 0.35 if gato else 0.48, corpo_galope, 0.22))

    def sentar(t):
        pose = trilha(t, [(0, EM_PE), (0.7, SENTADO), (1.8, somar(SENTADO, {"cabeca": (5, 0, 28)})),
                          (3.0, somar(SENTADO, {"cabeca": (-3, 8, -24)})), (4.0, SENTADO), (4.9, SENTADO), (5.6, EM_PE)])
        return somar(somar(pose, respira(t)), abana(t, 0.6, 10) if gato else abana(t, 1.8, 14))
    clipes["Sentar"] = (5.6, sentar)

    def descansar(t):
        # Deita abaixando o corpo inteiro, fica olhando em volta e levanta.
        olha = lambda y, p=0: somar(ESFINGE, {"cabeca": (p, 0, y)})
        # As traseiras chegam à posição final antes de o corpo terminar de baixar.
        meio = {**misturar(EM_PE, ESFINGE, 0.45), "TE": ESFINGE["TE"], "TD": ESFINGE["TD"]}
        pose = trilha(t, [(0, EM_PE), (0.7, meio), (1.3, ESFINGE), (2.6, olha(24, 4)), (4.0, olha(-20, -3)), (5.2, ESFINGE),
                          (6.6, ESFINGE), (7.2, meio), (7.9, EM_PE)])
        return somar(somar(pose, respira(t, 0.24, 1.2)), abana(t, 0.4, 8) if gato else abana(t, 1.2, 10))
    clipes["Descansar"] = (7.9, descansar)

    def lamber(t):
        sobe = {**SENTADO, "DE": (0.66 if gato else 0.85, 0.75 if gato else 1.16, 22, 0.15 if gato else 0.07),
                "pescoco": (-49 if gato else -57, 0, 15), "cabeca": (-39, 10, 4)}
        chaves = [(0, EM_PE), (0.7, SENTADO), (1.2, sobe)]
        for i in range(10):
            chaves += [(1.38 + 0.36 * i, somar(sobe, {"cabeca": (-9, 0, 0), "pescoco": (-4, 0, 0)})),
                       (1.56 + 0.36 * i, sobe)]
        t1 = 4.8
        if gato:
            rosto = {**sobe, "DE": (0.83, 1.23, 36, 0.61), "cabeca": (-30, 9, 0)}
            for i in range(2):
                chaves += [(t1 + 0.4, rosto), (t1 + 0.8, somar(rosto, {"DE": (-0.04, 0.24, 16, 0.06), "cabeca": (4, 10, 0)}))]
                t1 += 0.8
        chaves += [(t1 + 0.5, SENTADO), (t1 + 1.3, EM_PE)]
        return somar(trilha(t, chaves), respira(t))
    clipes["Lamber"] = (7.7 if gato else 6.1, lamber)

    def coçar(t):
        # A pata sai pela lateral da coxa antes de subir ao pescoço.
        abre = {**SENTADO, "TE": (1.6, 0.20, 10, 0.69)}
        ore = {**abre, "TE": (1.96 if gato else 1.55, 0.98 if gato else 1.18, 48, 0.72),
               "pescoco": (-12, -14, 15), "cabeca": (-10, -19, 12), "DE": (-0.02, 0, 0, 0.04)}
        chaves = [(0, EM_PE), (0.7, SENTADO), (0.9, abre), (1.2, ore)]
        for i in range(10):
            chaves += [(1.30 + 0.20 * i, somar(ore, {"TE": (-0.06, -0.20, -10, 0.06), "cabeca": (-4, 3, 0)})),
                       (1.40 + 0.20 * i, ore)]
        chaves += [(3.5, abre), (3.7, SENTADO), (4.4, EM_PE)]
        return trilha(t, chaves)
    clipes["Cocar"] = (4.4, coçar)

    def salto(t, inicio, fim, altura):
        # Trajetória balística entre a saída das patas e o primeiro contato.
        u = (t - inicio) / (fim - inicio)
        return {"voo": (4 * altura * u * (1 - u),)} if 0 < u < 1 else {}

    arco = {"raiz": (-16, 0, 0), "loc": (-0.14, 0, -0.30), "pescoco": (21, 0, 0), "cabeca": (4, 9, 0),
            **frente(1.05, 0, 0, 0.08), "cauda": (-10, 0)}

    def brincar(t):
        if not gato:
            chaves = [(0, EM_PE), (0.55, arco)]
            voo = {}
            for tempo, lado in [(1.25, 1), (2.25, -1), (3.25, 0)]:
                voo.update(salto(t, tempo + 0.08, tempo + 0.42, 0.58))
                pulo = {"loc": (0, 0.28 * lado, 0), "raiz": (6, -4 * lado, 0),
                        **frente(0.46, 0.55, -18, 0.12), **tras(0, 0.28, 6, 0.14)}
                pousa = {"loc": (0, 0.4 * lado, -0.37), "raiz": (-4, 0, 0),
                         **frente(0.4, 0, 0, 0.15), **tras(0, 0, 0, 0.12)}
                chaves += [(tempo, arco), (tempo + 0.25, pulo), (tempo + 0.5, pousa), (tempo + 0.92, arco)]
            chaves += [(4.4, arco), (5, EM_PE)]
            pose = somar(trilha(t, chaves), abana(t, 3, 16))
            return somar(pose, voo)

        agacha = {"raiz": (-4, 0, 0), "loc": (0, 0, -0.53), "pescoco": (10, 0, 0),
                  **frente(0.44, 0, 0, 0.06), **tras(0.24, 0, 0, 0.08), "cauda": (9, 0)}
        voo = {"loc": (0.76, 0, 0), "raiz": (-5, 0, 0), **frente(1.98, 0.64, -10, 0.1), **tras(0.22, 0.31, 5, 0.12)}
        pousa = {"loc": (1.5, 0, -0.49), "raiz": (-6, 0, 0), "pescoco": (9, 0, 0),
                 **frente(2.20, 0, 0, 0.08), **tras(1.64, 0, 0, 0.12)}
        chaves = [(0, EM_PE), (0.6, agacha)]
        for i in range(6):
            lado = 1 if i % 2 else -1
            chaves.append((0.6 + 0.16 * (i + 1), somar(agacha, {"loc": (0, 0.10 * lado, 0.08), "cauda": (0, 10 * lado)})))
        chaves += [(1.75, agacha), (2.05, voo), (2.35, pousa)]
        for i, k in enumerate(["DE", "DD"]):
            chaves += [(2.55 + i * 0.4, somar(pousa, {k: (0.24, 0.53, 10, 0), "cabeca": (0, 9, 0)})),
                       (2.75 + i * 0.4, pousa)]
        # Saltinho de volta para não arrastar as quatro patas para trás.
        volta = {"loc": (0.75, 0, -0.22), **frente(1.20, 0.27, -12, 0.12), **tras(0.82, 0.21, -7, 0.09)}
        chaves += [(3.6, pousa), (3.86, volta), (4.12, agacha), (4.6, EM_PE)]
        return somar(somar(trilha(t, chaves), salto(t, 1.83, 2.27, 1.04)), salto(t, 3.70, 4.02, 0.49))
    clipes["Brincar"] = (4.6 if gato else 5, brincar)

    recolhe = {"loc": (0, 0, -0.67), **frente(0.86, 0, 0, 0.13), **tras(0.28, 0, 0, 0.12),
               "pescoco": (-22, 0, 0), "cauda": (-9, 0) if gato else (0, 0)}

    def lado(s):
        return {**recolhe, "rolagem": (90 * s,), "loc": (0, -0.78 * s, -0.52),
                **frente(0.79, 0.04, 0, 0.02), **tras(0.30, 0.03, 0, 0.11),
                "pescoco": (-34, 0, 0), "cabeca": (-12, 0, 0)}

    def rolar(t):
        costas = {**lado(1), "rolagem": (180,), "loc": (0, -1.59, -0.34),
                  "pescoco": (-20 if gato else -52, 0, 0), "cabeca": (5, 0, 0),
                  **frente(0.64, 0.26, -23, 0.14), **tras(0.25, 0.20, 10, 0.13),
                  "cauda": (-4, 4) if gato else (4, 0)}
        chaves = [(0, EM_PE), (0.55, recolhe), (1.12, lado(1)), (1.7, costas)]
        for i in range(5):
            s = 1 if i % 2 == 0 else -1
            mexe = somar(costas, {"rolagem": (12 * s,), "loc": (0, -0.13 * s, 0),
                                  "DE": (0.23 * s, 0.18 * s, -12 * s, 0), "DD": (-0.23 * s, -0.18 * s, 12 * s, 0),
                                  "TE": (-0.21 * s, -0.15 * s, 0, 0), "TD": (0.21 * s, 0.15 * s, 0, 0)})
            chaves.append((1.7 + 0.45 * (i + 1), mexe))
        chaves += [(4.4, costas), (5.0, lado(1)), (5.65, recolhe), (6.3, EM_PE)]
        return trilha(t, chaves)
    clipes["Rolar"] = (6.3, rolar)

    def deitar(t):
        dormindo = {**lado(-1), "cauda": (-6, -4) if gato else (-6, 22), "rolagem": (-78,), "pescoco": (-33, 0, 6 if gato else 11), "cabeca": (-15, 0, 9),
                    "DE": (1.06, 0, 0, 0.03), "DD": (0.75, 0.08, 0, -0.44),
                    "TE": (0.46, 0, 0, 0.06), "TD": (0.43, 0.08, 0, -0.25)}
        chaves = [(0, EM_PE), (0.8, recolhe), (1.65, dormindo), (8.2, dormindo), (9.05, recolhe), (9.9, EM_PE)]
        return somar(trilha(t, chaves), respira(t, 0.21, 1.75))
    clipes["Deitar"] = (9.9, deitar)

    def espreguicar(t):
        estica = {**arco, "loc": (-0.25, 0, -0.26), "cabeca": (8, 0, 0), **frente(0.88, 0, 0, 0.07)}
        estica_tras = {"raiz": (5, 0, 0), "loc": (0.50, 0, -0.35), "pescoco": (-9, 0, 0),
                       **frente(0.54, 0, 0, 0.04), "TD": (-0.42, 0.18, -19, 0.1), "cauda": (5, 0)}
        return trilha(t, [(0, EM_PE), (0.9, estica), (2.4, somar(estica, {"cabeca": (8, 0, 0)})),
                          (3.2, estica_tras), (4.3, estica_tras), (5.1, EM_PE)])
    clipes["Espreguicar"] = (5.1, espreguicar)

    def pular(t):
        agacha = {"loc": (0, 0, -0.45), "raiz": (-4, 0, 0), "pescoco": (8, 0, 0),
                  **frente(0.20, 0, 0, 0.07), **tras(0.08, 0, 0, 0.07)}
        sobe = {"raiz": (12, 0, 0), "pescoco": (-4, 0, 0),
                **frente(0.48, 0.90, -22, 0.12), **tras(-0.16, 0.27, -18, 0.10)}
        desce = {"raiz": (-6, 0, 0), "pescoco": (9, 0, 0),
                 **frente(0.42, 0.32, -8, 0.08), **tras(0.11, 0.26, 8, 0.09)}
        chaves = [(0, EM_PE), (0.42, agacha)]
        voo = {}
        for inicio in ([0.42] if gato else [0.42, 1.14]):
            voo.update(salto(t, inicio + 0.10, inicio + 0.58, 1.84 if gato else 1.25))
            chaves += [(inicio + 0.25, sobe), (inicio + 0.49, desce), (inicio + 0.72, agacha)]
        chaves += [(chaves[-1][0] + 0.48, EM_PE)]
        return somar(trilha(t, chaves), voo)
    clipes["Pular"] = (1.62 if gato else 2.34, pular)

    def patinha(t):
        lado = "DD"
        da = {**SENTADO, lado: (0.89, 0.91, 7, 0.15), "cabeca": (0, 13, 0)}
        acena = somar(da, {lado: (-0.13, 0.30, 17, 0.08), "cabeca": (0, 5, 0)})
        chaves = [(0, EM_PE), (0.7, SENTADO), (1.2, da), (1.6, acena), (2.0, da), (2.4, acena), (2.8, da), (3.5, da),
                  (3.9, somar(SENTADO, {"cabeca": (0, -12, 0)})), (4.4, SENTADO), (5.1, EM_PE)]
        return somar(somar(trilha(t, chaves), respira(t)), abana(t, 3, 20) if not gato else abana(t, 0.7, 12))
    clipes["Patinha"] = (5.1, patinha)

    def farejar(t):
        baixo = {**EM_PE, "pescoco": (-40, 0, 0), "cabeca": (-25, 0, 0), "coluna": (-4, 0, 0), "cauda": (-5, 0)}
        chaves = [(0, EM_PE), (0.6, baixo)]
        for i in range(6):
            chaves.append((0.6 + 0.45 * (i + 1), somar(baixo, {"pescoco": (6 * (i % 2), 0, 14 * (1 if i % 3 else -1)), "cabeca": (-6 * (i % 2), 0, 8)})))
        chaves += [(3.6, baixo), (4.3, EM_PE)]
        cheira = {"cabeca": (2 * math.sin(2 * math.pi * 6 * t), 0, 0)}
        return somar(somar(trilha(t, chaves), cheira), abana(t, 1.5, 12) if not gato else {})
    clipes["Farejar"] = (4.3, farejar)
    return clipes


# ---------- malha ----------

def suavizar_dobras(mesh, arm, voltas):
    # Distribui os pesos na faixa de flexão para não pinçar a pele entre os ossos.
    pesos = np.zeros((len(mesh.data.vertices), len(mesh.vertex_groups)))
    for v in mesh.data.vertices:
        for g in v.groups:
            pesos[v.index, g.group] = g.weight
    x, _, z = pontos(mesh, arm).T
    faixa = np.flatnonzero((z > 0) & (z < 2.50)).tolist()
    a, b = arestas(mesh).T
    a, b = np.r_[a, b], np.r_[b, a]
    total = np.bincount(a)[:, None]
    for _ in range(voltas):
        soma = np.zeros_like(pesos)
        np.add.at(soma, a, pesos[b])
        pesos[faixa] = (pesos + soma / total)[faixa] * 0.5

    # A raiz da cauda fica junto da coxa. Devolve ao tronco a influência
    # que se espalhou para a frente da raiz ou para a perna do cão.
    t = np.clip((arm.data.bones[CAUDA[0]].head_local.x + 0.10 - x) / 0.4, 0, 1)
    if arm.name == "DogArmature":
        t *= np.clip((z - 0.96) / 0.58, 0, 1)
    raiz = mesh.vertex_groups["Bone"].index
    for osso in CAUDA:
        i = mesh.vertex_groups[osso].index
        peso = pesos[:, i] * (1 - t)
        pesos[:, raiz] += peso
        pesos[:, i] -= peso
    for i in faixa:
        for g in mesh.vertex_groups:
            if pesos[i, g.index] > 0.001:
                g.add([i], pesos[i, g.index], "REPLACE")
            else:
                g.remove([i])


def material(nome, cor, rug=0.4):
    m = bpy.data.materials.new(nome)
    m.diffuse_color = (*cor, 1)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*cor, 1)
    bsdf.inputs["Roughness"].default_value = rug
    return m


# Olho esquerdo na malha da IA, medido na prévia (scripts/modelos/ia): afastamento da linha
# central, altura e largura. Gerou o modelo de novo? Meça de novo.
OLHO_IA = {"cao": (0.21, 3.15, 0.098), "gato": (0.28, 2.78, 0.135)}

# Órbita esquerda no modelo do Quaternius: centro (frente, distância da linha central, altura),
# largura, altura e giro para fora. A malha nova recebe o equivalente mapeado (trocar_malha).
OLHO_QUATERNIUS = {"cao": (Vector((2.26, 0.218, 3.265)), 0.099, 0.073, 34),
                   "gato": (Vector((2.85, 0.242, 2.875)), 0.124, 0.094, 43)}
INCLINACAO_OLHO = 25


def plano_do_olho(especie):
    return rot(INCLINACAO_OLHO, 0, OLHO_QUATERNIUS[especie][3])


def rosto(mesh, arm, especie, centro, escala, nariz):
    """Esculpe as órbitas na própria pele (simétricas em Y = 0) e pinta a ponta do focinho.
    escala: tamanho da cabeça nova sobre a antiga. nariz: (ponta, raio)."""
    gato = especie == "gato"
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    local = arm.matrix_world.inverted() @ mesh.matrix_world
    inversa = local.inverted()
    meio = 0
    _, largura, altura, _ = OLHO_QUATERNIUS[especie]
    largura, altura = largura * escala, altura * escala
    plano = plano_do_olho(especie)
    normal = plano.col[0]

    def coordenadas(p):
        q = Vector((p.x, abs(p.y - meio), p.z)) - centro
        d, u, v = plano.transposed() @ q
        return u / largura, v / altura, d

    # Refina só os olhos e o nariz para preservar o contorno das manchas pequenas.
    ponta, raio = nariz
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    arestas = set()
    for face in bm.faces:
        if ((local @ face.calc_center_median()) - ponta).length < 1.6 * raio:
            arestas.update(face.edges)
        uv = [coordenadas(local @ v.co) for v in face.verts]
        if min(abs(d) for u, v, d in uv) > 0.14 * escala:
            continue
        us, vs, _ = zip(*uv)
        if min(us) <= 1.55 and max(us) >= -1.55 and min(vs) <= 1.55 and max(vs) >= -1.55:
            arestas.update(face.edges)
    bmesh.ops.subdivide_edges(bm, edges=list(arestas), cuts=4, use_grid_fill=True)
    bm.to_mesh(mesh.data)
    bm.free()

    # A malha já tem o relevo do nariz: só pinta a ponta. "Pink" vira o rosa do focinho no site.
    mesh.data.materials.append(bpy.data.materials.get("Pink") if gato else material("Nariz", (0.020, 0.015, 0.014), 0.46))
    for face in mesh.data.polygons:
        if ((local @ face.center) - ponta).length < raio:
            face.material_index = len(mesh.data.materials) - 1

    # O GLB também guarda a cor de base para visualizadores sem o shader da vitrine.
    olho = mesh.data.attributes.new("_OLHO", "FLOAT_VECTOR", "POINT")
    cores = mesh.data.color_attributes.new(name="Rosto", type="BYTE_COLOR", domain="POINT")
    mesh.data.color_attributes.active_color = cores
    cabeca = mesh.vertex_groups[CORPO["cabeca"]]
    for vert in mesh.data.vertices:
        i = vert.index
        cores.data[i].color = (1, 1, 1, 1)
        p = local @ vert.co
        u, v, d = coordenadas(p)
        lado = 1 if p.y >= meio else -1
        olho.data[i].vector = (u, v, lado if abs(d) < 0.155 * escala else 0)
        r = math.hypot(u, v)
        if abs(d) > 0.155 * escala or r > 2:
            continue
        # Transição da bochecha à região rígida do crânio. Os dois olhos
        # acompanham a cabeça mesmo quando o pescoço se dobra para lamber.
        peso = suave(min(1, (2 - r) / 0.55))
        for g in vert.groups:
            g.weight *= 1 - peso
        cabeca.add([i], peso, "ADD")
        direcao = Vector((normal.x, lado * normal.y, normal.z))
        # Suaviza a inclinação da testa no centro e rebaixa a área sob a pálpebra.
        ajuste = min(0.035 * escala, max(-0.035 * escala, d)) * suave(min(1, max(0, 1.60 - r)))
        recuo = ajuste + 0.010 * escala * math.exp(-1.6 * r * r)
        bordo = 0.005 * escala * math.exp(-13 * (r - 1.12) ** 2)
        vert.co = inversa @ (p + (bordo - recuo) * direcao)
        if r < 1.08:
            iris = (0.34, 0.24, 0.075) if gato else (0.12, 0.045, 0.012)
            pupila = math.hypot(u / (0.36 if gato else 0.53), v / 0.74)
            cores.data[i].color = (*(iris if r < 0.88 and pupila > 1 else (0.009, 0.006, 0.005)), 1)
    mesh.data.update()
    arm.data.pose_position = "POSE"


# ---------- prévia ----------
def previa(arm, clipes, especie):
    sc = bpy.context.scene
    pasta = "/tmp/pets-previa"
    os.makedirs(pasta, exist_ok=True)
    s = arm.scale[0]
    bpy.ops.mesh.primitive_plane_add(size=40)
    chao = bpy.context.active_object
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"; cam.data.ortho_scale = 10 * s
    cam.location = (8 * s, -12 * s, 2.4 * s)
    cam.rotation_euler = (math.radians(88), 0, math.radians(32))
    sc.camera = cam
    r = sc.render
    r.engine = "BLENDER_WORKBENCH"; r.resolution_x = 240; r.resolution_y = 170
    sc.display.shading.color_type = "MATERIAL"
    arquivos = []
    for nome, (dur, _) in clipes.items():
        arm.animation_data.action = bpy.data.actions[nome]
        linha = []
        for i in range(6):
            f = round((0.08 + 0.84 * i / 5) * dur * FPS)
            sc.frame_set(f)
            r.filepath = f"{pasta}/{especie}_{nome}_{i}.png"
            bpy.ops.render.render(write_still=True)
            linha.append(r.filepath)
        arquivos.append((nome, linha))
    arm.animation_data.action = bpy.data.actions["Idle"]
    bpy.data.objects.remove(chao); bpy.data.objects.remove(cam)
    with open(f"{pasta}/{especie}.txt", "w") as f:
        for nome, linha in arquivos: f.write(nome + " " + " ".join(linha) + "\n")


# ---------- malha gerada por IA ----------
# scripts/modelos/ia/{Dog,Cat}.glb: saída do clean_ai_model.py (modo voxel, ~4k triângulos).
# A malha nova veste o esqueleto do Quaternius: os ossos vão para os marcos medidos
# no corpo novo e os pesos saem do calor dos ossos (parent automático).

def pontos(obj, arm):
    M = np.array(arm.matrix_world.inverted() @ obj.matrix_world)
    co = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", co)
    return co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]


def arestas(obj):
    e = np.empty(len(obj.data.edges) * 2, dtype=np.int64)
    obj.data.edges.foreach_get("vertices", e)
    return e.reshape(-1, 2)


class Marcos:
    """Chão, barriga, ombros, quadris e focinho de uma malha no espaço da armadura."""
    def __init__(self, P, arestas, ombro_x, quadril_x):
        self.P, self.ombro_x, self.quadril_x = P, ombro_x, quadril_x
        self.A, self.B = P[arestas[:, 0]], P[arestas[:, 1]]
        self.chao = P[:, 2].min()
        self.altura = P[:, 2].max() - self.chao
        self.barriga = self.fatia((ombro_x + quadril_x) / 2)[:, 2].min()
        self.focinho = P[:, 0].max()

    def fatia(self, x):
        """Contorno da malha no plano X = x. Corta as arestas: a malha antiga tem poucos vértices."""
        a, b = self.A[:, 0] - x, self.B[:, 0] - x
        corta = (a * b <= 0) & (a != b)
        t = (a[corta] / (a[corta] - b[corta]))[:, None]
        return self.A[corta] + t * (self.B[corta] - self.A[corta])

    def secao(self, x):
        """Base e topo do tronco/cabeça numa fatia vertical (sem as pernas)."""
        z = self.fatia(x)[:, 2]
        z = z[z > self.barriga]
        return z.min(), z.max()

    def mapear(self, p, nova):
        """Leva um ponto da linha central desta malha para o lugar equivalente na nova."""
        if p.x <= self.ombro_x:
            t = (p.x - self.quadril_x) / (self.ombro_x - self.quadril_x)
            x = nova.quadril_x + t * (nova.ombro_x - nova.quadril_x)
        else:
            t = (p.x - self.ombro_x) / (self.focinho - self.ombro_x)
            x = nova.ombro_x + t * (nova.focinho - nova.ombro_x)
        a0, a1 = self.secao(p.x)
        b0, b1 = nova.secao(x)
        return Vector((x, 0, b0 + (p.z - a0) / (a1 - a0) * (b1 - b0)))


def patas(P, chao, altura):
    """Centro de cada pata no chão: frente/trás pelo maior vão em X, lado pelo sinal de Y."""
    pes = P[P[:, 2] < chao + 0.12 * altura]
    xs = np.sort(pes[:, 0])
    i = np.diff(xs).argmax()
    corte = (xs[i] + xs[i + 1]) / 2
    return {("D" if frente else "T") + ("E" if esq else "D"):
            pes[((pes[:, 0] > corte) == frente) & ((pes[:, 1] > 0) == esq)].mean(axis=0)
            for frente in (True, False) for esq in (True, False)}


def nivelar(P):
    """Gira a malha para as quatro patas tocarem o mesmo chão (a IA às vezes entrega o bicho inclinado)."""
    chao, altura = P[:, 2].min(), np.ptp(P[:, 2])
    solas = []
    for c in patas(P, chao, altura).values():
        q = P[(np.linalg.norm(P[:, :2] - c[:2], axis=1) < 0.08 * altura) & (P[:, 2] < chao + 0.15 * altura)]
        solas.append(q[q[:, 2].argmin()])
    S = np.array(solas)
    a, b, _ = np.linalg.lstsq(np.c_[S[:, :2], np.ones(4)], S[:, 2], rcond=None)[0]
    R = np.array(Vector((-a, -b, 1)).normalized().rotation_difference(Vector((0, 0, 1))).to_matrix())
    return P @ R.T


def subir_perna(P, pata, alturas, altura):
    """Centro da perna em cada altura pedida, subindo pela coluna a partir da pata."""
    passo, raio = 0.02 * altura, 0.08 * altura
    centro, z, saida = pata[:2].copy(), pata[2], []
    for alvo in alturas:
        while z < alvo:
            z = min(alvo, z + passo)
            anel = P[(np.abs(P[:, 2] - z) < passo) & (np.linalg.norm(P[:, :2] - centro, axis=1) < raio)]
            if len(anel):
                centro = anel[:, :2].mean(axis=0)
        saida.append(Vector((*centro, alvo)))
    return saida


def cauda(m):
    """Cinco pontos da raiz à ponta da cauda. Parte da ponta (o ponto mais longe do quadril)
    e segue os anéis em direção ao corpo até o anel engrossar: ali a cauda vira anca."""
    a, b = m.secao(m.quadril_x)
    quadril = np.array((m.quadril_x, 0, (a + b) / 2))
    resto = m.P[(m.P[:, 0] < m.quadril_x) & (m.P[:, 2] > m.barriga)]
    ponta = resto[np.linalg.norm(resto - quadril, axis=1).argmax()]
    d = np.linalg.norm(resto - ponta, axis=1)
    passo = 0.03 * m.altura
    trilha, espessuras = [ponta], []
    for r in np.arange(passo, d.max(), passo):
        anel = resto[np.abs(d - r) < passo / 2]
        if not len(anel):
            continue
        centro = anel.mean(axis=0)
        espessura = np.linalg.norm(anel - centro, axis=1).max()
        if len(espessuras) > 3 and espessura > 2.5 * np.median(espessuras):
            break
        trilha.append(centro)
        espessuras.append(espessura)
    trilha = np.array(trilha[::-1])
    comprimento = np.r_[0, np.cumsum(np.linalg.norm(np.diff(trilha, axis=0), axis=1))]
    return [Vector([np.interp(f * comprimento[-1], comprimento, trilha[:, i]) for i in range(3)])
            for f in np.linspace(0, 1, 5)]


def girar(Q, guinada, rolagem):
    """rot(0, rolagem, guinada) aplicado a cada linha de Q, com ângulos (graus) por ponto ou fixos."""
    g, r = np.radians(guinada), np.radians(rolagem)
    y = Q[:, 1] * np.cos(r) - Q[:, 2] * np.sin(r)
    z = Q[:, 1] * np.sin(r) + Q[:, 2] * np.cos(r)
    return np.c_[Q[:, 0] * np.cos(g) - y * np.sin(g), Q[:, 0] * np.sin(g) + y * np.cos(g), z]


def endireitar_cabeca(P, faces, pivo, base):
    """A IA costuma entregar o bicho de cabeça virada. Procura o giro (guinada e rolagem em
    torno da nuca) que deixa a cabeça mais simétrica em Y e desvira o pescoço aos poucos."""
    pivo, base = np.array(pivo), np.array(base)
    superficie = BVHTree.FromPolygons((P - pivo).tolist(), faces)
    # Posição ao longo do pescoço: 0 na base (ombros), 1 na nuca. Vale para pescoço deitado ou em pé.
    t = (P - base) @ (pivo - base) / np.sum((pivo - base) ** 2)
    cab = P[t > 0.9] - pivo
    cab = cab[np.linspace(0, len(cab) - 1, min(len(cab), 300)).astype(int)]
    def assimetria(g, r):
        # Gira, espelha em Y (pelo plano mediano) e desfaz o giro: numa cabeça simétrica
        # o ponto espelhado cai de volta na superfície original.
        R = np.array(rot(0, r, g))
        Q = cab @ R.T
        Q[:, 1] = 2 * np.median(Q[:, 1]) - Q[:, 1]
        return np.mean([superficie.find_nearest(q)[3] for q in (Q @ R).tolist()])
    melhor = min(((g, r) for g in range(-30, 31, 3) for r in range(-30, 31, 3)), key=lambda a: assimetria(*a))
    melhor = min(((melhor[0] + dg, melhor[1] + dr) for dg in range(-3, 4) for dr in range(-3, 4)),
                 key=lambda a: assimetria(*a))
    if assimetria(*melhor) > 0.8 * assimetria(0, 0):
        melhor = (0, 0)  # o giro quase não ajuda: só desloca
    w = np.clip(t, 0, 1)
    w = w * w * (3 - 2 * w)
    # O plano de simetria da cabeça fica fora do centro quando o pescoço curva de lado.
    desvio = np.median(cab @ np.array(rot(0, melhor[1], melhor[0])).T, axis=0)[1]
    print(f"cabeça endireitada: guinada {melhor[0]}°, rolagem {melhor[1]}°, desvio lateral {desvio:.2f}")
    Q = girar(P - pivo, melhor[0] * w, melhor[1] * w)
    Q[:, 1] -= desvio * w
    return Q + pivo


def trocar_malha(arm, velha, arquivo, especie):
    bpy.context.scene.frame_set(1)
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    ossos = arm.data.bones
    pe = {k: ossos[v[2]].head_local for k, v in PERNAS.items()}
    antiga = Marcos(pontos(velha, arm), arestas(velha), (pe["DE"].x + pe["DD"].x) / 2, (pe["TE"].x + pe["TD"].x) / 2)

    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, "scripts/modelos/ia", arquivo + ".glb"))
    nova = next(o for o in bpy.context.selected_objects if o.type == "MESH")
    # A decimação deixa vértices repetidos, que o calor dos ossos não alcança.
    bm = bmesh.new()
    bm.from_mesh(nova.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    # Regulariza os triângulos estreitos do decimador sem encolher a silhueta.
    for _ in range(7):
        bm.normal_update()
        deslocamentos = []
        for v in bm.verts:
            media = sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges)
            d = media - v.co
            deslocamentos.append(0.55 * (d - 0.86 * d.dot(v.normal) * v.normal))
        for v, d in zip(bm.verts, deslocamentos):
            v.co += d
    bm.to_mesh(nova.data)
    bm.free()
    P = pontos(nova, arm)
    # Alinha o eixo longo com +X, cabeça (o ponto mais alto) para a frente.
    centro = P[:, :2].mean(axis=0)
    eixo = np.linalg.eigh(np.cov((P[:, :2] - centro).T))[1][:, -1]
    if (P[P[:, 2].argmax(), :2] - centro) @ eixo < 0:
        eixo = -eixo
    c, s = eixo
    P[:, :2] = (P[:, :2] - centro) @ np.array([[c, -s], [s, c]])
    P = nivelar(P)
    # Mesma altura da cabeça que o modelo antigo, patas no mesmo chão, centrado em Y.
    def topo_frente(Q):
        return Q[Q[:, 0] > np.median(Q[:, 0]), 2].max() - Q[:, 2].min()
    P *= topo_frente(antiga.P) / topo_frente(P)
    P[:, 2] += antiga.chao - P[:, 2].min()
    novas = patas(P, antiga.chao, antiga.altura)
    P[:, 1] -= np.mean([p[1] for p in novas.values()])  # a linha central passa entre as patas
    meio_antigo = (antiga.ombro_x + antiga.quadril_x) / 2
    P[:, 0] += meio_antigo - (novas["DE"][0] + novas["DD"][0] + novas["TE"][0] + novas["TD"][0]) / 4
    novas = patas(P, antiga.chao, antiga.altura)
    def marcos():
        return Marcos(P, arestas(nova), (novas["DE"][0] + novas["DD"][0]) / 2, (novas["TE"][0] + novas["TD"][0]) / 2)
    m = marcos()
    P = endireitar_cabeca(P, [list(f.vertices) for f in nova.data.polygons], antiga.mapear(ossos["Bone.003"].head_local, m),
                          antiga.mapear(ossos["Bone.002"].head_local, m))
    if especie == "cao":
        # A cauda lateral desloca o eixo principal. Centraliza a ponta do focinho
        # com uma pequena correção de guinada a partir da base do pescoço.
        nariz = P[P[:, 0] > P[:, 0].max() - 0.05].mean(axis=0)
        base = antiga.mapear(ossos["Bone.002"].head_local, m)
        giro = -math.degrees(math.atan2(nariz[1], nariz[0] - base.x))
        w = np.clip((P[:, 2] - base.z) / 0.6, 0, 1) * np.clip((P[:, 0] - base.x + 0.6) / 0.8, 0, 1)
        P = girar(P - np.array(base), giro * w, 0) + np.array(base)
    m = marcos()

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    eixos_z = {b.name: b.z_axis.copy() for b in eb}
    for b in eb:
        b.use_connect = False
    # Alturas das articulações escalam com o vão entre o chão e a barriga.
    k = (m.barriga - m.chao) / (antiga.barriga - antiga.chao)
    def altura(z):
        return m.chao + (z - antiga.chao) * k
    trilhas = {lado: subir_perna(P, novas[lado], [altura(eb[p].head.z), altura(eb[b].head.z), m.barriga - 0.03 * m.altura], m.altura)
               for lado, (a, b, p) in PERNAS.items()}
    for lado, (a, b, p) in PERNAS.items():
        t, j, topo = trilhas[lado]
        # Ombros e quadris ficam simétricos: as duas pernas saem da mesma cintura.
        par = trilhas[lado[0] + ("D" if lado[1] == "E" else "E")][2]
        ombro = Vector(((topo.x + par.x) / 2, math.copysign((abs(topo.y) + abs(par.y)) / 2, topo.y), altura(eb[a].head.z)))
        pe_vetor = (eb[p].tail - eb[p].head) * k
        eb[a].head, eb[a].tail = ombro, j
        eb[b].head, eb[b].tail = j, t
        eb[p].head, eb[p].tail = t, t + pe_vetor
        ik = {"DE": "IKFrontLeft", "DD": "IKFrontRight", "TE": "IKBackLeft", "TD": "IKBackRight"}[lado]
        eb[ik].head, eb[ik].tail = t, t + pe_vetor
    cadeia = cauda(m)
    # Olho: o ponto do rosto visto de frente no afastamento e na altura medidos.
    afastamento, altura_olho, largura = OLHO_IA[especie]
    superficie = BVHTree.FromPolygons(P.tolist(), [list(f.vertices) for f in nova.data.polygons])
    nuca_x = antiga.mapear(ossos[CORPO["cabeca"]].head_local, m).x
    centro = superficie.ray_cast(Vector((m.focinho + 1, afastamento, altura_olho)), Vector((-1, 0, 0)))[0]
    ponta = Vector(P[P[:, 0] > m.focinho - 0.01 * m.altura].mean(axis=0))
    face = {"centro": centro, "escala": largura / OLHO_QUATERNIUS[especie][1], "nariz": (ponta, float(0.1 * (m.focinho - nuca_x)))}
    for n in CORPO.values():
        eb[n].head, eb[n].tail = antiga.mapear(eb[n].head, m), antiga.mapear(eb[n].tail, m)
    for n, h, t in zip(CAUDA, cadeia, cadeia[1:]):
        eb[n].head, eb[n].tail = h, t
    for b in eb:
        if b.name.endswith("_end"):
            pai = b.parent
            b.head, b.tail = pai.tail, pai.tail + (pai.tail - pai.head).normalized() * b.length * k
        b.align_roll(eixos_z[b.name])
    bpy.ops.object.mode_set(mode="OBJECT")

    material = velha.data.materials[0]
    nome = velha.name
    bpy.data.objects.remove(velha)
    nova.data.vertices.foreach_set("co", P.ravel())
    nova.data.update()
    nova.data.materials.clear()
    nova.data.materials.append(material)
    nova.name = nova.data.name = nome
    nova.parent = None
    nova.matrix_world = arm.matrix_world
    for b in ossos:
        b.use_deform = not (b.name.startswith("IK") or b.name.endswith("_end"))
    bpy.ops.object.select_all(action="DESELECT")
    nova.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    sem_peso = sum(1 for v in nova.data.vertices if not v.groups)
    assert sem_peso == 0, f"{arquivo}: {sem_peso} vértices sem peso (o calor dos ossos falhou)"
    # O descanso agora é a pose da própria malha: o Idle do Quaternius não se aplica mais.
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    bpy.data.actions.new("Idle").use_fake_user = True
    arm.animation_data_create()
    return nova, face


# ---------- principal ----------
for especie, arquivo in (("cao", "Dog"), ("gato", "Cat")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.fbx(filepath=os.path.join(RAIZ, "scripts/modelos", arquivo + ".fbx"))
    sc.render.fps = FPS  # A importação do FBX redefine o FPS da cena.
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh = next(o for o in bpy.data.objects if o.type == "MESH")
    for a in bpy.data.actions:
        a.name = a.name.split("|")[-1]
        a.use_fake_user = True
    mesh, face = trocar_malha(arm, mesh, arquivo, especie)
    suavizar_dobras(mesh, arm, 15)
    rosto(mesh, arm, especie, **face)
    rig = Rig(arm, mesh)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    clipes = comportamentos(especie)
    for nome, (dur, fn) in clipes.items():
        rig.gravar(nome, dur, fn)
    # No terreno irregular só é preciso consultar os pontos que chegam ao piso.
    atributo = mesh.data.attributes.new("_APOIO", "FLOAT", "POINT")
    atributo.data.foreach_set("value", rig.pele.apoios.astype(np.float32))
    arm.animation_data.action = bpy.data.actions["Idle"]
    if "previa" in OPCOES:
        previa(arm, clipes, especie)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(PASTA, arquivo + ".glb"), export_format="GLB", export_animation_mode="ACTIONS",
        export_frame_step=1, export_optimize_animation_size=True, export_apply=False, export_yup=True,
        export_texcoords=False, export_def_bones=False, export_attributes=True,
        export_vertex_color="ACTIVE", export_all_vertex_colors=True,
    )
    print("OK", arquivo, sorted(a.name for a in bpy.data.actions))
