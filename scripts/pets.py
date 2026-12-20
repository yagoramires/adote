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
PERNAS = {  # Úmero/fêmur, antebraço/tíbia, metacarpo/metatarso, dedos.
    "DE": ["Bone.017", "Bone.018", "CarpoE", "Bone.019"], "DD": ["Bone.014", "Bone.015", "CarpoD", "Bone.016"],
    "TE": ["Bone.008", "Bone.009", "TarsoE", "Bone.010"], "TD": ["Bone.011", "Bone.012", "TarsoD", "Bone.013"],
}


# Curva do rabo do gato no chão: a raiz vira para o lado e as demais
# articulações acompanham o piso até a ponta (inclinação, rolagem, giro).
CAUDA_SENTADA = dict(zip(CAUDA, [(-78, 0, 82), (0, 18, 9), (0, 18, 18), (0, 10, 0)]))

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

        mesh.data.calc_loop_triangles()
        self.faces = [tuple(f.vertices) for f in mesh.data.loop_triangles]
        dominantes = self.pontos[:, 3, :].argmax(axis=0)
        membros = {n for perna in PERNAS.values() for n in perna}
        self.pernas = {i for i, n in enumerate(dominantes) if self.nomes[n] in membros}
        pata = {i for i, n in enumerate(dominantes) if self.nomes[n] in PERNAS["DE"][1:]}
        self.faces_pata = [f for f in self.faces if not pata.isdisjoint(f)]
        boca = rest["Lingua"].translation
        self.ponta_lingua = [local @ v.co - boca for v in mesh.data.vertices
                             if self.nomes[dominantes[v.index]] == "Lingua" and (local @ v.co).x > boca.x - 0.16]

    def pata(self, M):
        matrizes = np.array([M[n] for n in self.nomes])
        vertices = np.einsum("imj,ijk->km", matrizes[:, :3, :], self.pontos)
        return BVHTree.FromPolygons(vertices.tolist(), self.faces_pata, all_triangles=True)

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
        self.gato = arm.name == "CatArmature"
        self.bones = sorted((b for b in arm.data.bones if not b.name.startswith("IK") and not b.name.endswith("_end")), key=lambda b: len(b.parent_recursive))
        self.rest = {b.name: b.matrix_local.copy() for b in self.bones}
        self.torax = {b.name for b in self.bones if b.name == CORPO["coluna"] or
                      any(p.name == CORPO["coluna"] for p in b.parent_recursive)}
        self.pai = {b.name: (b.parent.name if b.parent else None) for b in self.bones}
        arm.animation_data.action = bpy.data.actions["Idle"]
        bpy.context.scene.frame_set(1)
        self.base = {b.name: arm.pose.bones[b.name].matrix_basis.copy() for b in self.bones}
        self.neutra = {b.name: arm.pose.bones[b.name].matrix.copy() for b in self.bones}
        self.pele = Pele(mesh, arm, self.rest)
        self.perna_de = {o: k for k, v in PERNAS.items() for o in v}
        self.comp = {k: tuple(arm.data.bones[n].length for n in v[:3]) for k, v in PERNAS.items()}
        # Alvo de cada pata: a base dos dedos na pose de descanso da malha.
        def pulso(a, b):
            p = (arm.data.bones[PERNAS[a][-1]].head_local + arm.data.bones[PERNAS[b][-1]].head_local) / 2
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
            lateral = dy - max(-0.32, min(0.32, dy))
            pose = {**pose, "loc": (dx, dy - lateral, dz)}
        M = {}
        for b in self.bones:
            n = b.name
            if n in M: continue
            if n in self.perna_de:
                k = self.perna_de[n]
                self.perna(M, k, pose.get(k, (0, 0, 0, 0)), pose.get("esfinge", (0,))[0])
                continue
            _, H = self.herdado(n, M)
            parte = next((k for k, v in CORPO.items() if v == n), None)
            if parte:
                R = rot(*pose.get(parte, (0, 0, 0)))
            elif n.startswith("Escapula"):
                # A escápula desliza sobre a caixa torácica acompanhando a passada.
                dx = pose.get("D" + n[-1], (0,))[0] - pose.get("loc", (0,))[0]
                R = rot((18 if self.gato else 13) * math.tanh(dx))
            elif n in CAUDA:
                p, y = pose.get("cauda", (0, 0))
                # A cauda baixa do gato precisa levantar na raiz antes de dobrar a ponta.
                if p < 0 and self.gato:
                    p *= 2.5 if n == CAUDA[0] else 0.5
                lateral_cauda = pose.get("cauda_lateral", (0,))[0]
                inclinacao, rolagem, giro = CAUDA_SENTADA[n]
                R = rot(p + inclinacao * lateral_cauda, rolagem * lateral_cauda, y + giro * lateral_cauda)
            else:
                R = Matrix.Identity(3)
            cabeca = H.translation.copy()
            if parte == "raiz": cabeca += Vector(pose.get("loc", (0, 0, 0)))
            M[n] = Matrix.Translation(cabeca) @ (R @ H.to_3x3()).to_4x4()
        # O peito gira sobre a coluna com as patas dianteiras já recolhidas.
        # A transformação em torno da bacia leva junto o restante do corpo.
        if "rolagem" in pose:
            torcao, inclinacao, deslocamento = pose.get("torcao", (0, 0, 0))
            pivo = M[CORPO["coluna"]].translation
            peito = Matrix.Translation(pivo) @ rot(0, torcao).to_4x4() @ Matrix.Translation(-pivo)
            giro = (rot(0, pose["rolagem"][0]) @ rot(inclinacao)).to_4x4()
            pivo = M["Bone"].translation
            giro = Matrix.Translation(pivo) @ giro @ Matrix.Translation(-pivo)
            giro.translation.y += lateral + deslocamento
            M = {n: giro @ (peito @ m if n in self.torax else m) for n, m in M.items()}
        if "enroscar" in pose:
            self.enroscar(M, *pose["enroscar"])
        # Folga submilimétrica para a interpolação de rotações entre amostras.
        dz = pose.get("voo", (0,))[0] + 0.0025 - self.pele.base(M)
        for m in M.values():
            m.translation.z += dz
        return M

    def enroscar(self, M, arco, virar_pescoco, repouso):
        """Fecha o corpo do gato no plano do chão, com os membros já dobrados."""
        def girar(pivo, ossos, rotacao):
            p = M[pivo].translation
            giro = Matrix.Translation(p) @ rotacao.to_4x4() @ Matrix.Translation(-p)
            for nome in ossos:
                M[nome] = giro @ M[nome]

        coluna, pescoco, cabeca = CORPO["coluna"], CORPO["pescoco"], CORPO["cabeca"]
        # Aproxima as duas cinturas sem encurtar a coluna nem esticar as patas.
        girar(coluna, self.torax, rot(y=-arco))
        girar(coluna, M.keys() - self.torax, rot(y=arco))
        girar(pescoco, (pescoco, cabeca), rot(y=-virar_pescoco))

        # O pescoço absorve parte da torção para o rosto ficar sobre o antebraço.
        eixo = (M[cabeca].translation - M[pescoco].translation).normalized()
        girar(pescoco, (pescoco,), Matrix.Rotation(math.radians(23 * repouso), 3, eixo))
        alvo = rot(2, -35, -86) @ self.rest[cabeca].to_3x3()
        rosto = M[cabeca].to_quaternion().slerp(alvo.to_quaternion(), repouso)
        M[cabeca] = Matrix.Translation(M[cabeca].translation) @ rosto.to_matrix().to_4x4()

        # Transfere o peso para o antebraço e a lateral do quadril.
        girar(coluna, M, rot(6 * repouso, 22 * repouso, 10 * repouso))

        # A raiz desce pela coxa e a ponta se curva para dentro junto ao chão.
        direcoes = [(-12, -68), (-7, -43), (-1, -22), (-2, -7)]
        neutra = Matrix.Identity(3).to_quaternion()
        for i, (inclinacao, giro) in enumerate(direcoes):
            nome = CAUDA[i]
            alvo = rot(inclinacao, y=giro).col[0]
            delta = M[nome].to_3x3().col[1].rotation_difference(alvo)
            girar(nome, CAUDA[i:], neutra.slerp(delta, repouso).to_matrix())

    def perna(self, M, k, alvo, esfinge):
        """Cadeia digitígrada com três segmentos rígidos até a base dos dedos."""
        a, b, c, pe = PERNAS[k]
        frente = k[0] == "D"
        lado = 1 if k[1] == "E" else -1
        x, z = self.frente if frente else self.tras
        dx, dz, ponta, abertura = alvo
        y = self.neutra[pe].translation.y + lado * abertura
        H = self.herdado(a, M)[1].translation
        v = Vector((x + dx, y, z + dz)) - H
        eixo = v.normalized()
        l1, l2, l3 = self.comp[k]
        comprimento = l1 + l2 + l3
        margem = 0.025 * comprimento
        limite = comprimento - margem
        d = v.length
        if d > limite:
            d = limite + margem * (1 - math.exp((limite - d) / margem))
        T = H + eixo * d
        # O plano de flexão acompanha o eixo do membro. Cotovelo para
        # trás, joelho para a frente. A pata não gira em torno da tíbia.
        # A direção perpendicular no plano sagital continua definida quando
        # a pata traseira passa da altura do quadril ao coçar a orelha.
        if frente:
            polo = Vector((-1, lado * 0.075, 0))
        else:
            polo = Vector((-eixo.z, lado * (0.27 if self.gato else 0.35), eixo.x))
        normal = (polo - eixo * polo.dot(eixo)).normalized()
        folga = comprimento - d
        flexao = min(1, folga / (0.27 * comprimento))
        if frente:
            # O carpo fica quase alinhado ao antebraço no apoio e flexiona no ar.
            dobra = (52 if self.gato else 46) * min(1, max(0, dz / 0.4))
            # Ao rolar, os dedos se voltam para o peito junto com o pulso.
            dobra += min(32, max(0, -ponta - 38))
            if self.gato and k == "DE":
                dobra += 34 * esfinge
            pulso = math.radians((8 if self.gato else 10) - dobra) * math.sqrt(flexao)
            raio = math.sqrt(l2*l2 + l3*l3 + 2*l2*l3*math.cos(pulso))
            dist = (l1*l1 - raio*raio + d*d) / (2*d)
            K = H + eixo * dist + normal * math.sqrt(max(0, l1*l1 - dist*dist))
            u = (T - K).normalized()
            giro = math.atan2(l2*math.sin(pulso), l3 + l2*math.cos(pulso))
            J = T - (u * math.cos(giro) - eixo.cross(normal).cross(u) * math.sin(giro)) * l3
        else:
            # Jarrete recuado: a tíbia desce para trás e o metatarso volta
            # para a frente. A inclinação diminui ao estender a perna.
            recolhe = suave(min(1, max(0, (eixo.x - 0.45) / 0.5)))
            ang = math.radians((19 if self.gato else 15) * (1 - recolhe) + 2 * recolhe) * math.sqrt(flexao)
            ang += math.radians(8 if self.gato else 13) * esfinge  # Metatarso quase paralelo ao chão no descanso.
            J = T - l3 * (eixo * math.cos(ang) + normal * math.sin(ang))
            u = (J-H).normalized()
            raio = (J-H).length
            dist = (l1*l1 - l2*l2 + raio*raio) / (2*raio)
            K = H + u * dist + eixo.cross(normal).cross(u) * math.sqrt(max(0, l1*l1 - dist*dist))
        for n, ponto, direcao in ((a, H, K-H), (b, K, J-K), (c, J, T-J), (pe, T, rot(ponta) @ Vector((1, 0, 0)))):
            base = self.neutra[n].to_3x3()
            giro = base.col[1].rotation_difference(direcao).to_matrix()
            M[n] = Matrix.Translation(ponto) @ (giro @ base).to_4x4()

    def lamber(self, M, extensao, angulo):
        # Mede a superfície já deformada da pata no instante da lambida. O
        # primeiro ponto do dorso a tocá-la limita o avanço da língua inteira.
        cabeca = CORPO["cabeca"]
        cranio = M[cabeca] @ self.rest[cabeca].inverted()
        boca = self.rest["Lingua"].translation
        giro = rot(angulo)
        direcao = cranio.to_3x3() @ giro.col[0]
        origem = cranio @ boca
        pata = self.pele.pata(M)
        alcance = 0.26 if self.gato else 0.37
        for ponto in self.pele.ponta_lingua:
            p = origem + cranio.to_3x3() @ (giro @ ponto)
            hit = pata.ray_cast(p, direcao, alcance)[0]
            if hit is not None:
                alcance = (hit - p).length
        matriz = (cranio.to_3x3() @ giro @ self.rest["Lingua"].to_3x3()).to_4x4()
        matriz.translation = origem + direcao * (alcance - 0.003) * extensao
        M["Lingua"] = matriz

    def acomodar(self, mesh, nome, pose):
        """Forma corretiva para a pele que os ossos das pernas puxam ao dobrar."""
        M = self.avaliar(pose)
        matrizes = np.array([M[n] for n in self.pele.nomes])
        x, y, z = np.einsum("imj,ijk->mk", matrizes[:, :3, :], self.pele.pontos)
        faixa = lambda v: suave(np.clip(v, 0, 1))
        if nome == "Descansar":
            # Perfil longitudinal medido do vão da barriga até o peito.
            c = -0.42 if self.gato else -0.29
            perfil = np.interp(x, [c - 0.5, c - 0.18, c, 0, 0.33, 0.65, 1, 1.35],
                               [0, 0.44, 0.69, 0.31, 0.18, 0.22, 0.13, 0] if self.gato else
                               [0, 0.47, 0.76, 0.55, 0.31, 0.18, 0.14, 0])
            largura = np.interp(x, [c - 0.26, c, 0.04, 0.28, 0.8], [0.25, 0.365, 0.52, 0.60, 0.47])
            centro = faixa((largura - np.abs(y)) / (largura - 0.10))
            tronco = faixa((pontos(mesh, self.arm)[:, 2] - 0.56) / 0.45)
            queda = tronco * np.minimum(perfil * centro * faixa((1.44 - z) / 0.93),
                                        np.maximum(0, z - 0.018) * 0.985)
        else:
            # Base arredondada sob a bacia. Preserva a cauda e as laterais das coxas.
            d = x - M["Bone.008"].translation.x
            peso = faixa((d + 0.50) / 0.42) * faixa((0.49 - d) / 0.36)
            peso *= faixa((0.68 - np.abs(y)) / 0.36) * faixa((1.24 - z) / 0.76)
            limite = 0.009 + 1.45 * np.maximum(0, np.abs(y) - 0.28)**2 + 1.4 * np.maximum(0, -0.08 - d)**2
            queda = np.minimum(0.48 * peso, np.maximum(0, z - limite) * 0.97)

        # O GLB aplica as formas antes da armadura. Desfaz a rotação ponderada
        # dos ossos para que o deslocamento final seja vertical na pose de apoio.
        ids = np.flatnonzero(queda > 1e-5)
        inversas = np.array([self.rest[n].inverted() for n in self.pele.nomes])
        pesos = self.pele.pontos[:, 3, ids]
        rotacoes = np.einsum("ni,njk->ijk", pesos, (matrizes @ inversas)[:, :3, :3])
        alvo = np.zeros((len(ids), 3))
        alvo[:, 2] = -queda[ids]
        delta = np.linalg.solve(rotacoes, alvo[:, :, None])[:, :, 0]
        chave = mesh.shape_key_add(name=nome, from_mix=False)
        for i, v in zip(ids, delta):
            chave.data[int(i)].co += Vector(v)
        # Usa a mesma deformação na validação de colisões e no mapa de apoio.
        local = np.einsum("njk,ik,ni->nji", inversas[:, :3, :3], delta, pesos)
        return chave, ids, local

    def gravar(self, nome, duracao, fn, forma=None):
        act = bpy.data.actions.new(nome)
        act.use_fake_user = True
        self.arm.animation_data.action = act
        if forma:
            chave, ids, delta = forma
            base = self.pele.pontos[:, :3, ids]
            anim = chave.id_data.animation_data_create()
            anim.action = act
            anim.action_slot = act.slots.new("KEY", nome)
        pbs = self.arm.pose.bones
        for f in range(round(duracao * FPS) + 1):
            t = f / FPS
            pose = fn(t)
            if forma:
                # O tecido acomoda-se no fim da descida e solta ao levantar.
                fim = 1.3 if nome == "Descansar" else 0.7
                w = suave(np.clip((min(t, duracao - t) / fim - 0.65) / 0.35, 0, 1))
                chave.value = w
                chave.keyframe_insert("value", frame=f)
                self.pele.pontos[:, :3, ids] = base + w * delta
            M = self.avaliar(pose)
            if "lingua" in pose:
                self.lamber(M, *pose["lingua"])
            if "validar" in OPCOES:
                self.pele.validar(M, nome, f / FPS)
            for b in self.bones:
                n = b.name
                rel, _ = self.herdado(n, M)
                B = rel.inverted() @ M[n]
                pb = pbs[n]
                pb.rotation_quaternion = B.to_quaternion()
                pb.keyframe_insert("rotation_quaternion", frame=f, group=n)
                if n in ("Bone", "Lingua"):
                    pb.location = B.to_translation()
                    pb.keyframe_insert("location", frame=f, group=n)
        if forma:
            self.pele.pontos[:, :3, ids] = base
            track = anim.nla_tracks.new()
            track.mute = True
            strip = track.strips.new(nome, 0, act)
            strip.action_slot = anim.action_slot
            anim.action = None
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
    # O quadril desce e a coluna sustenta o peito. Os jarretes vêm para
    # a frente, junto ao corpo, com as pontas das patas apoiadas no chão.
    # O gato junta as dianteiras sob o peito. Cada par de traseiras recebe
    # o mesmo alvo em espelho, inclusive a inclinação dos dedos.
    if gato:
        inclina, coluna = 35, -2.5
        dianteiras = frente(-0.36, -0.03, 0, -0.3)
        traseiras = tras(1.35, 0.016, -31, -0.035)
    else:
        inclina, coluna = 22, 23.3
        dianteiras = frente(-0.36, -0.04, 0, -0.16)
        traseiras = tras(1.41, -0.004, -27, -0.070)
    SENTADO = {"raiz": (inclina, 0, 0), "coluna": (coluna, 0, 0), "loc": (-0.04, 0, -0.975 if gato else -1.45),
               "pescoco": (-7, 0, 0), "cabeca": (7 - inclina - coluna, 0, 0),
               "cauda": (0, 0) if gato else (-26, -6), "cauda_lateral": (1 if gato else 0,),
               **dianteiras, **traseiras}
    # No descanso, os jarretes baixam junto ao corpo enquanto os
    # antebraços recebem o peso. O carpo esquerdo do gato é mais saliente.
    apoio = ({"DE": (1.27, -0.102, -25, 0.05), "DD": (1.25, -0.085, -8, 0.05)}
             if gato else frente(1.25, -0.031, -5, 0.05))
    ESFINGE = {
        "esfinge": (1,), "raiz": (9, 0, 0), "coluna": (-5, 0, 0),
        "loc": (0.1, 0, -1.05 if gato else -1.20), "pescoco": (16, 0, 0), "cabeca": (-12, 0, 0),
        "cauda": (-11, 6) if gato else (-5, 10), **apoio,
        **tras(1.34 if gato else 1.36, -0.082 if gato else 0.002, -25, 0.075 if gato else -0.03),
    }
    clipes = {}

    def idle(t):
        return somar(somar(EM_PE, respira(t, 0.25)), {
            "cabeca": (1.5 * math.sin(math.pi * t), 0, 6 * math.sin(math.pi * t / 2)),
            **abana(t, 0.5 if gato else 1.25, 7 if gato else 11),
        })
    clipes["Idle"] = (4, idle)

    # Distância percorrida por ciclo, em unidades da armadura (ver escala.ts).
    PASSOS = {"Walking": 2.6 if gato else 2.85, "Trote": 4.15 if gato else 4.45, "Correr": 6.85 if gato else 7.15}

    def marcha(nome, ciclo, atrasos, apoio, alturas, corpo):
        passo = PASSOS[nome]
        galope = nome == "Correr"

        def fn(t):
            fase = t / ciclo
            pose = corpo(fase)
            for k, atraso in atrasos.items():
                dianteira = k[0] == "D"
                u = (fase - atraso) % 1
                # Em apoio, a velocidade relativa do pé cancela o avanço no mapa.
                x = passo * (apoio / 2 - u)
                h = pe = 0
                if u > apoio:
                    w = (u - apoio) / (1 - apoio)
                    x += passo * suave(w)
                    # Encurta só a passagem por baixo do tronco. Os dedos
                    # conservam a velocidade de contato na saída e na chegada.
                    recolhe = w if dianteira else 1 - w
                    if recolhe < 0.5 and nome != "Walking":
                        desvio = 0.26 if galope else 0.085
                        x += (1 if dianteira else -1) * desvio * math.sin(math.tau * recolhe) ** 2
                    # A pata dobra logo depois de deixar o solo. A traseira
                    # recolhe primeiro, enquanto a dianteira ainda alcança à frente.
                    if galope and dianteira and w > 0.5:
                        x -= (0.215 if gato else 0.105) * math.sin(math.tau * w) ** 2
                    arco = math.sin(math.pi * w) ** 2
                    h = arco * (1 + (0.12 if dianteira else 0.32) * math.sin(math.tau * w))
                    pe = -arco * ((21 if dianteira else 16) * math.sin(math.tau * w) + 9)
                abertura = (-0.08 if dianteira else -0.045) if gato else 0.02 * h
                if not dianteira and nome != "Walking":
                    abertura += (0.24 if galope else 0.095) + (0.115 if not gato and not galope else 0.035) * h
                avanco = (0.11 if dianteira else 0.095) if galope else (0.035 if dianteira else 0.07)
                pose[k] = (x + avanco, alturas[0 if dianteira else 1] * h, pe, abertura)
            return pose

        clipes[nome] = (ciclo, fn)

    def andar(fase):
        # A bacia acompanha a traseira de apoio. O peito gira em oposição.
        a = math.tau * fase
        balanco = math.sin(a)
        sobe = math.cos(2 * a - 0.5)
        giro = (2.8 if gato else 1.9) * math.cos(a)
        passo = (1.45 if gato else 2.1) * math.sin(2 * a - 0.5)
        return {"loc": (0, (0.038 if gato else 0.064) * balanco,
                        (-0.15 if gato else -0.16) - (0.024 if gato else 0.039) * sobe),
                "raiz": (passo, 1.6 * balanco, giro), "coluna": (-1.55 * passo - 1.1, -2.7 * balanco, -1.7 * giro),
                "pescoco": (0.7 * passo, 0, 0.35 * giro), "cabeca": (0.8 * sobe, balanco, 0.35 * giro),
                "cauda": (1.5 * math.sin(2 * a - 1), (5 if gato else 8) * math.sin(a - 0.9))}

    atraso = 0.2 if gato else 0.235
    marcha("Walking", 1.5, {"TE": 0, "DE": atraso, "TD": 0.5, "DD": 0.5 + atraso},
           0.54 if gato else 0.55, (0.21, 0.17) if gato else (0.265, 0.21), andar)

    def trotar(fase):
        # Os pares diagonais alternam. O peito absorve a carga no meio do apoio.
        a = math.tau * fase
        quique = math.cos(2 * a + 0.35)
        balanco = math.sin(a)
        return {"loc": (0, 0.018 * balanco, (-0.18 if gato else -0.2) + (0.034 if gato else 0.052) * quique),
                "raiz": (1.4 * quique, 1.3 * balanco, 1.6 * math.cos(a)),
                "coluna": (-2.5 * quique - 1.8, -2.2 * balanco, -3.1 * math.cos(a)),
                "pescoco": (-6 + 1.2 * quique, 0, 0), "cabeca": (5 - 1.4 * math.sin(2 * a), 0, 1.5 * math.cos(a)),
                "cauda": ((-6 if gato else -11) - 2 * quique, 5 * math.sin(a - 0.6))}

    marcha("Trote", 0.9, {"TE": 0, "DD": 0.015, "TD": 0.5, "DE": 0.515},
           0.39, (0.26, 0.22) if gato else (0.33, 0.27), trotar)

    def galopar(fase):
        # Agrupa as patas sob a barriga antes de impulsionar com as traseiras.
        a = math.tau * (fase + 0.075)
        dobra = math.cos(a)
        empurra = math.sin(a)
        flexao = (8.5 if gato else 6.5) * dobra
        inclina = 4.2 * empurra
        pose = {"loc": (0, 0.025 * empurra, -0.215 - 0.055 * math.sin(2 * a - 0.9)),
                "raiz": (flexao + inclina, 0, 1.3 * empurra),
                "coluna": (-1.65 * flexao, 0, -2.4 * empurra),
                "pescoco": ((-3 if gato else -12) + 0.45 * flexao - 0.8 * inclina, 0, 0),
                "cabeca": ((1 if gato else 9) - 2.5 * empurra, 0, empurra),
                "cauda": (-9 - 4 * dobra, 3 * math.sin(a - 0.6))}
        # Suspensão estendida e recolhida, entre os dois grupos de apoios.
        u = (fase % 0.5 - 0.32) / 0.18
        if 0 < u < 1:
            altura = (0.13 if fase < 0.5 else 0.085) * (1.12 if gato else 1)
            pose["voo"] = (4 * altura * u * (1 - u),)
        return pose

    marcha("Correr", 1.0, {"TE": 0, "TD": 0.09, "DD": 0.5, "DE": 0.59},
           0.23, (0.35, 0.29) if gato else (0.435, 0.33), galopar)

    def trilha_sentado(t, chaves):
        pose = trilha(t, chaves)
        # Dois passos curtos ao recolher as patas e ao voltar a ficar em pé.
        u = min(t / chaves[1][0], (chaves[-1][0] - t) / (chaves[-1][0] - chaves[-2][0]))
        if 0 < u < 1:
            for k, inicio in (("TE", 0), ("TD", 0.055 if gato else 0.13)):
                w = suave(max(0, min(1, (u - inicio) / 0.74)))
                x, z, pe, abertura = traseiras[k]
                pose[k] = (x * w, z * w + 0.07 * math.sin(math.pi * w), pe * w, abertura * w)
        return pose

    def sentar(t):
        pose = trilha_sentado(t, [(0, EM_PE), (0.7, SENTADO), (1.8, somar(SENTADO, {"cabeca": (3, 0, 12)})),
                          (3.0, somar(SENTADO, {"cabeca": (-3, 5, -12)})), (4.0, SENTADO), (4.9, SENTADO), (5.6, EM_PE)])
        if gato:
            # Depois dos passos, o gato acomoda a bacia sobre os jarretes.
            w = suave(min(1, t / 0.7, (5.6 - t) / 0.7))
            pose = somar(pose, {"loc": (0, 0, -0.04 * w), "raiz": (-5 * w, 0, 0), "coluna": (5 * w, 0, 0)})
        return somar(somar(pose, respira(t)), abana(t, 0.6, 3) if gato else abana(t, 1.8, 8))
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
        # Dobra o pulso em direção ao queixo e apoia o peso na outra pata.
        sobe = {**SENTADO, "DE": (0.9, 1.3, 30, -0.04) if gato else (0.77, 1.58, 26, 0.01),
                "pescoco": (-57 if gato else -67, 0, 16), "cabeca": (-24, 4, 6)}
        if gato:
            sobe = somar(sobe, {"coluna": (-8, 0, 0), "cabeca": (7, 0, 0)})
        contato = somar(sobe, {"cabeca": (-3, 0, 0), "pescoco": (-5, 0, 0),
                                "DE": (0.01, 0.04, 4, 0)})
        chaves = [(0, EM_PE), (0.7, SENTADO), (1.2, sobe)]
        periodo = 0.36 if gato else 0.45
        for i in range(10 if gato else 8):
            inicio = 1.2 + periodo * i
            chaves += [(inicio + periodo * 0.38, {**contato, "lingua": (1, -12)}),
                       (inicio + periodo * 0.62, {**contato, "lingua": (1, -29)}),
                       (inicio + periodo, sobe)]
        t1 = 4.8
        if gato:
            # Esfrega a lateral do focinho na pata úmida.
            rosto = somar(contato, {"DE": (0.11, 0, 8, 0.06), "pescoco": (-2, 0, 0)})
            esfrega = somar(rosto, {"DE": (0.07, 0.03, 6, 0.09), "cabeca": (-1, 7, -16)})
            for i in range(2):
                chaves += [(t1 + 0.4, rosto), (t1 + 0.8, esfrega)]
                t1 += 0.8
        chaves += [(t1 + 0.5, SENTADO), (t1 + 1.3, EM_PE)]
        return somar(trilha_sentado(t, chaves), respira(t))
    clipes["Lamber"] = (7.7 if gato else 6.1, lamber)

    def coçar(t):
        # Ao coçar, transfere o peso para liberar a perna que sobe ao pescoço.
        abre = {**SENTADO, "loc": (-0.10, 0, -0.90 if gato else -1.21), "raiz": (36 if gato else 38, 0, 0),
                "coluna": (-12, 0, 0), "TE": (1.6, 0.20, 10, 0.69)}
        # A cabeça se inclina até os dedos alcançarem a região abaixo da
        # orelha. O gato gira também a bacia para liberar o joelho.
        if gato:
            alto = {**abre, "raiz": (28, 6, 0), "coluna": (-4, -6, 0), "TE": (1.87, 1.49, 70, 0.852),
                    "pescoco": (-52, -55, 49.3), "cabeca": (-7, 0, -17)}
            desce = {"TE": (0.09, -0.065, -12, 0.021), "pescoco": (0, -3.6, 3)}
            ciclos = 10
        else:
            # Recolhe a outra pata sob a bacia para sustentar o peso.
            abre["TD"] = (0.92, 0.017, -50, -0.258)
            alto = {**abre, "TE": (1.635, 1.855, 70, 0.496),
                    "pescoco": (-51, -50, 45.25), "cabeca": (-4, -12, -33)}
            desce = {"TE": (0.08, -0.14, -14, -0.085), "pescoco": (0, 0, 1.55)}
            ciclos = 8
        alto["DE"] = (-0.02, -0.046, 0, 0.04) if gato else (-0.24, -0.052, 0, -0.04)
        baixo = somar(alto, {**desce, "cabeca": (-3, 1, 0)})
        chaves = [(0, EM_PE), (0.7, SENTADO), (0.9, abre), (1.2, alto)]
        periodo = 2 / ciclos
        for i in range(ciclos):
            inicio = 1.2 + periodo * i
            chaves += [(inicio + periodo / 2, baixo), (inicio + periodo, alto)]
        chaves += [(3.5, abre), (3.7, SENTADO), (4.4, EM_PE)]
        pose = trilha_sentado(t, chaves)
        if not gato and 1.2 < t < 3.2:
            # A pata acompanha a curva da bochecha no meio da coçada.
            u = suave(abs(2 * ((t - 1.2) / periodo % 1) - 1))
            pose = somar(pose, {"TE": (0, 0, 0, -0.024 * 4 * u * (1 - u))})
        return pose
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
            chaves += [(2.55 + i * 0.4, somar(pousa, {k: (0.38, 0.32, 10, 0.05), "cabeca": (0, 9, 0)})),
                       (2.75 + i * 0.4, pousa)]
        # Saltinho de volta para não arrastar as quatro patas para trás.
        volta = {"loc": (0.75, 0, -0.22), **frente(1.20, 0.27, -12, 0.12), **tras(0.82, 0.21, -7, 0.09)}
        chaves += [(3.6, pousa), (3.86, volta), (4.12, agacha), (4.6, EM_PE)]
        return somar(somar(trilha(t, chaves), salto(t, 1.83, 2.27, 1.04)), salto(t, 3.70, 4.02, 0.49))
    clipes["Brincar"] = (4.6 if gato else 5, brincar)

    recolhe = {"loc": (0, 0, -0.67), **frente(0.86, 0, 0, 0.13), **tras(0.28, 0, 0, 0.12),
               "pescoco": (-22, 0, 0), "cauda": (-9, 0) if gato else (0, 0)}

    def rolar(t):
        # Os ombros iniciam o giro. A bacia acompanha com atraso e as patas
        # se recolhem alternadas antes de voltar a sustentar o peso.
        def faixa(inicio, fim):
            return suave(max(0, min(1, (t - inicio) / (fim - inicio))))

        def volta(inicio, fim, atraso=0):
            return faixa(inicio + atraso, fim + atraso) - faixa(4.25 + atraso, 5.49 + atraso)

        deitado = faixa(0.06, 0.71) - faixa(5.41, 6.22)
        peito = volta(0.48, 1.68)
        bacia = volta(0.48, 1.68, 0.135 if gato else 0.11)
        costas = faixa(0.69, 1.43) - faixa(4.41, 5.29)
        brinca = faixa(1.35, 1.95) - faixa(3.85, 4.55)
        onda = math.tau * (t - 1.74) * (0.83 if gato else 1.05)
        chuta = math.tau * (t - 1.8) * (1.36 if gato else 1.65)
        # Uma pausa entre dois impulsos, com o primeiro mais forte no cão.
        energia = brinca * (1 - 0.62 * math.exp(-((t - 2.85) / 0.28) ** 2))
        quadril = 178 * bacia + energia * (23 if gato else 20) * math.sin(onda - 0.8)
        torax = 178 * peito + energia * (22 if gato else 21) * math.sin(onda + 0.55)
        baixo = {**recolhe, "loc": (0, 0, -0.80 if gato else -0.95), "pescoco": (-34, 0, 0),
                 **frente(0.94, 0, 0, 0.08), **tras(0.64 if gato else 0.90, 0, 0, 0.19 if gato else 0.32)}
        barriga = {"loc": (0, 0, -0.46), "pescoco": (-53 if gato else -58, 0, 0),
                   "cabeca": (-15, 0, 0), **frente(0.79, 0.36, -94 if gato else -83, 0.15), **tras(0.52, 0.12, -6, 0.19)}
        pose = misturar(misturar(EM_PE, baixo, deitado), barriga, costas)
        pose["rolagem"] = (quadril,)
        pose["torcao"] = (torax - quadril, -6 * costas, -0.009 * (quadril + torax) / 2)
        for k, fase in (("DE", 0), ("DD", 2.8), ("TE", 4.6), ("TD", 1.55)):
            # O gato recolhe mais os pulsos. O cão pedala com as traseiras.
            dianteira = k[0] == "D"
            a = (onda if dianteira and gato else chuta) + fase
            alcance = (0.29 if gato else 0.36) if dianteira else (0.19 if gato else 0.26)
            dobra = (0.21 if gato else 0.185) if dianteira else 0.105
            pose = somar(pose, {k: (energia * alcance * math.sin(a), energia * dobra * math.sin(a + 0.55),
                                    energia * (24 if dianteira else 13) * math.cos(a + 0.6),
                                    0.045 * energia * math.sin(a))})
        # A pata do lado de baixo se dobra sob o peito e só se estende
        # enquanto o peso passa do ombro para os dedos na volta.
        recolher = math.sin(math.pi * max(0, min(1, (t - 4.42) / 1.04))) ** 2
        return somar(pose, {
            "DD": (0.15 * recolher, (0.32 if gato else 0.20) * recolher, -10 * recolher, 0),
            "pescoco": (brinca * 3 * math.cos(onda), 0, -9 * math.sin(math.pi * peito) + 6 * brinca * math.sin(onda)),
            "cabeca": (-4 * brinca * math.sin(onda), 9 * brinca * math.sin(onda + 1), 6 * brinca * math.cos(onda)),
            "cauda": (-3 * costas, deitado * 7 * math.sin(onda - 1.3)),
        })
    clipes["Rolar"] = (6.3, rolar)

    def deitar(t):
        if gato:
            cama = {"loc": (0, 0, -0.68), "rolagem": (-95,), "torcao": (17, 0, 0.86),
                    "pescoco": (-31, -18, -12), "cabeca": (-12, 0, 0), "enroscar": (46, 18, 1),
                    "DE": (0.48, 0.22, -9, -0.26), "DD": (1.03, 0.35, 30, -0.69),
                    "TE": (0.39, 0, -8, 0.11), "TD": (0.26, -0.23, -44, -0.55)}
            pose = trilha(t, [(0, EM_PE), (0.67, recolhe), (1.95, cama), (8.05, cama), (9.22, recolhe), (9.9, EM_PE)])
            return somar(pose, respira(t, 0.28, 0.7))
        # O cão se apoia nos antebraços e acomoda a anca de lado. A coluna
        # compensa a inclinação da bacia para manter os dois ombros nivelados.
        deitado = {
            "loc": (0.04, 0, -1.35), "raiz": (11, -13, 0), "coluna": (-7, 13, 0),
            "DE": (1.30, -0.14, -11, 0.14), "DD": (1.22, -0.155, -2, 0.14),
            "TE": (1.40, -0.125, -5, 0.49), "TD": (1.22, -0.09, -46, 0.34),
            "pescoco": (10, 0, -6), "cabeca": (-12, 0, -4), "cauda": (8, 33),
        }
        abaixa = {"loc": (0, 0, -0.76), "raiz": (-8, 0, 0), "pescoco": (14, 0, 0),
                  **frente(1.05, 0, 0, 0.12), **tras(0.41, 0, 0, 0.22), "cauda": (3, 12)}
        atento = {**deitado, "pescoco": (9, 0, -43), "cabeca": (-16, 0, -42)}
        pose = trilha(t, [(0, EM_PE), (0.7, abaixa), (1.58, deitado), (2.73, atento),
                          (5.1, somar(atento, {"cabeca": (4, -5, 9)})), (6.45, atento),
                          (8.1, deitado), (9.18, abaixa), (9.9, EM_PE)])
        return somar(pose, respira(t, 0.30, 0.36))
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
        acena = somar(da, {lado: (-0.09, 0.25, 17, 0.08), "cabeca": (0, 5, 0)})
        chaves = [(0, EM_PE), (0.7, SENTADO), (1.2, da), (1.6, acena), (2.0, da), (2.4, acena), (2.8, da), (3.5, da),
                  (3.9, somar(SENTADO, {"cabeca": (0, -12, 0)})), (4.4, SENTADO), (5.1, EM_PE)]
        return somar(somar(trilha_sentado(t, chaves), respira(t)), abana(t, 3, 12) if not gato else abana(t, 0.7, 3))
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
    x, y, z = pontos(mesh, arm).T
    faixa = np.flatnonzero((z > 0) & (z < 2.50)).tolist()
    a, b = arestas(mesh).T
    a, b = np.r_[a, b], np.r_[b, a]
    total = np.bincount(a)[:, None]
    for passo in range(voltas):
        if passo == 11:
            faixa = np.flatnonzero((z > 0.55) & (z < 2.5))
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
    # Mantém a parte de trás da coxa presa à bacia ao recolher os joelhos.
    quadril = arm.data.bones["Bone.008"].head_local
    altura = z / quadril.z
    # Na malha do gato, a coxa direita está mais à frente que a esquerda.
    desvio = 0.16 * np.clip(-y / 0.30, 0, 1) if arm.name == "CatArmature" else 0
    traseira = np.clip((quadril.x + desvio - x + 0.10) / 0.36, 0, 1)
    apoio = (0.53 + 0.44 * desvio if arm.name == "CatArmature" else 0.50) * traseira * np.exp(-((altura - 0.68) / 0.26)**2)
    apoio *= np.clip((x - arm.data.bones[CAUDA[0]].head_local.x + 0.15) / 0.22, 0, 1)
    pesos *= 1 - apoio[:, None]
    pesos[:, raiz] += apoio
    for i in range(len(pesos)):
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


# Centro lateral, altura e raios horizontal e vertical de cada órbita.
OLHO_IA = {"cao": (0.21, 3.15, 0.107, 0.085), "gato": (0.25, 2.78, 0.134, 0.109)}


def rampa(x, inicio, fim):
    return suave(max(0, min(1, (x - inicio) / (fim - inicio))))


def peso_cranio(p, gato):
    # A mandíbula, as faces e as orelhas giram com o crânio. Dissipa a
    # influência ao longo da garganta e da nuca, preservando o pescoço.
    x, y, z = p
    if gato:
        testa = rampa(z, 2.33, 2.71) * rampa(x, 0.58, 0.92)
        queixo = rampa(z, 2.17, 2.36) * rampa(x + 0.55 * (z - 2.4), 1.22, 1.55)
    else:
        testa = rampa(z, 2.56, 3.01) * rampa(x, 0.88, 1.25)
        queixo = rampa(z, 2.33, 2.57) * rampa(x + 0.7 * (z - 2.6), 1.59, 2.01)
    return max(testa, queixo)


def trufa(bm, inversa, ponta, gato, indice):
    # Nariz arredondado no topo e estreito na base, com depressões nas narinas.
    comprimento, largura, altura = (0.047, 0.068, 0.047) if gato else (0.094, 0.123, 0.089)
    centro = Vector((ponta.x - 0.004, 0, ponta.z))
    for v in bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=22, radius=1)["verts"]:
        x, y, z = v.co
        narina = math.exp(-((abs(y) - 0.52) / 0.25)**2 - ((z - 0.18 * abs(y)) / 0.25)**2)
        x -= 0.52 * max(0, x) * narina
        y *= 1 + (0.48 if gato else 0.32) * z
        z -= 0.10 * math.exp(-(y / 0.22)**2) * max(0, z)
        v.co = inversa @ (centro + Vector((comprimento * x, largura * y, altura * z)))
        for face in v.link_faces:
            face.material_index = indice
            face.smooth = True


def modelar_lingua(mesh, arm, gato):
    # O pivô fica no lábio. A língua recolhida repousa por dentro do focinho.
    boca = Vector((1.81, 0, 2.507) if gato else (2.49, 0, 2.765))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    ossos = arm.data.edit_bones
    lingua = ossos.new("Lingua")
    lingua.parent = ossos[CORPO["cabeca"]]
    lingua.head, lingua.tail = boca, boca + Vector((0.1, 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    grupo = mesh.vertex_groups.new(name="Lingua")
    mesh.data.materials.append(material("Lingua", (0.66, 0.12, 0.17), 0.38))
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    pesos = bm.verts.layers.deform.verify()
    local = mesh.matrix_world.inverted() @ arm.matrix_world
    comprimento, largura = (0.30, 0.062) if gato else (0.42, 0.088)
    for v in bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1)["verts"]:
        x, y, z = v.co
        # Alarga a ponta e marca o sulco central no dorso.
        u = (1 + x) / 2
        z -= 0.21 * max(0, z) * math.exp(-30 * y * y)
        v.co = local @ (boca + Vector((comprimento * (u - 1) - 0.05, largura * y * (0.75 + u * 0.55), largura * 0.39 * z)))
        v[pesos][grupo.index] = 1
        for face in v.link_faces:
            face.material_index = len(mesh.data.materials) - 1
            face.smooth = True
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()


def rosto(mesh, arm, especie, centro, ponta):
    gato = especie == "gato"
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    local = arm.matrix_world.inverted() @ mesh.matrix_world
    inversa = local.inverted()
    _, _, largura, altura = OLHO_IA[especie]
    plano = rot(12, 0, 32 if gato else 30)
    normal = plano.col[0]

    def coordenadas(p):
        q = Vector((p.x, abs(p.y), p.z)) - centro
        d, u, v = plano.transposed() @ q
        return u / largura, v / altura, d

    # Refina a malha apenas nas órbitas e no focinho.
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    # Recupera a curva da testa entre as orelhas e suaviza a quina da mandíbula.
    for vert in bm.verts:
        p = local @ vert.co
        peso = peso_cranio(p, gato)
        if not peso:
            continue
        testa = rampa(p.z, centro.z + 0.07, centro.z + 0.31)
        p.z += (0.058 if gato else 0.069) * peso * testa * math.exp(-(p.y / 0.32)**2)
        if not gato:
            bochecha = math.exp(-((p.z - 2.83) / 0.15)**2 - ((p.x - 1.95) / 0.31)**2)
            p.y *= 1 - 0.084 * peso * bochecha
        vert.co = inversa @ p

    # Arredonda o contorno original de baixa resolução antes dos detalhes.
    cranio = {v for v in bm.verts if peso_cranio(local @ v.co, gato) == 1}
    bordas = [e for e in bm.edges if all(v in cranio for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=bordas, cuts=1, use_grid_fill=True)
    regiao = [v for v in bm.verts if peso_cranio(local @ v.co, gato) == 1]
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=regiao, factor=0.52, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    arestas = set()
    for face in bm.faces:
        p = local @ face.calc_center_median()
        if (p - ponta).length < (0.29 if gato else 0.40):
            arestas.update(face.edges)
        uv = [coordenadas(local @ v.co) for v in face.verts]
        if min(abs(d) for u, v, d in uv) > 0.15:
            continue
        us, vs, _ = zip(*uv)
        if min(us) <= 1.55 and max(us) >= -1.55 and min(vs) <= 1.55 and max(vs) >= -1.55:
            arestas.update(face.edges)
    bmesh.ops.subdivide_edges(bm, edges=list(arestas), cuts=1, use_grid_fill=True)

    # Arredonda as duas almofadas dos bigodes e separa o lábio inferior.
    raio = 0.115 if gato else 0.165
    for vert in bm.verts:
        p = local @ vert.co
        frente = rampa(p.x, ponta.x - 3 * raio, ponta.x - raio)
        if not frente:
            continue
        p.y -= ponta.y * frente * (1 - rampa(p.z, ponta.z, centro.z))
        u, v = abs(p.y) / raio, (p.z - ponta.z) / raio
        volume = math.exp(-((u - 0.85) / 0.78)**2 - ((v + 0.63) / 0.55)**2)
        sulco = math.exp(-(u / 0.23)**2 - ((v + 0.64) / 0.53)**2)
        p.x += frente * raio * ((0.29 if gato else 0.19) * volume - 0.10 * sulco)
        vert.co = inversa @ p

    mesh.data.materials.append(bpy.data.materials.get("Pink") if gato else material("Nariz", (0.020, 0.015, 0.014), 0.46))
    trufa(bm, inversa, ponta, gato, len(mesh.data.materials) - 1)
    bm.to_mesh(mesh.data)
    bm.free()

    olho = mesh.data.attributes.new("_OLHO", "FLOAT_VECTOR", "POINT")
    cores = mesh.data.color_attributes.new(name="Rosto", type="BYTE_COLOR", domain="POINT")
    mesh.data.color_attributes.active_color = cores
    cabeca = mesh.vertex_groups[CORPO["cabeca"]]
    for vert in mesh.data.vertices:
        i = vert.index
        cores.data[i].color = (1, 1, 1, 1)
        p = local @ vert.co
        peso = peso_cranio(p, gato)
        if peso > 0:
            for g in vert.groups:
                g.weight *= 1 - peso
            cabeca.add([i], peso, "ADD")
        u, v, d = coordenadas(p)
        lado = 1 if p.y >= 0 else -1
        olho.data[i].vector = (u, v, lado if abs(d) < 0.14 else 0)
        r = math.hypot(u, v)
        if abs(d) > 0.14 or r > 1.65:
            continue
        # Córnea convexa com um sulco junto à pálpebra.
        direcao = Vector((normal.x, lado * normal.y, normal.z))
        relevo = largura * (0.13 * math.exp(-1.5 * r*r) - 0.05 * math.exp(-18 * (r - 1.05)**2))
        vert.co = inversa @ (p + (relevo - d) * (1 - rampa(r, 0.7, 1.65)) * direcao)
        if r < 1.08:
            iris = (0.34, 0.24, 0.075) if gato else (0.12, 0.045, 0.012)
            pupila = math.hypot(u / (0.36 if gato else 0.53), v / 0.74)
            cores.data[i].color = (*(iris if r < 0.88 and pupila > 1 else (0.009, 0.006, 0.005)), 1)
    mesh.data.update()
    arm.data.pose_position = "POSE"


# ---------- prévia ----------
def previa(arm, clipes, especie, formas):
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
        if nome in formas:
            chave = formas[nome][0]
            anim = chave.id_data.animation_data
            anim.action = arm.animation_data.action
            anim.action_slot = next(slot for slot in anim.action.slots if slot.target_id_type == "KEY")
        linha = []
        for i in range(6):
            f = round((0.08 + 0.84 * i / 5) * dur * FPS)
            sc.frame_set(f)
            r.filepath = f"{pasta}/{especie}_{nome}_{i}.png"
            bpy.ops.render.render(write_still=True)
            linha.append(r.filepath)
        if nome in formas:
            anim.action = None
            chave.value = 0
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
    pe = {k: ossos[v[-1]].head_local for k, v in PERNAS.items()}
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
               for lado, (a, b, c, p) in PERNAS.items()}
    for lado, (a, b, c, p) in PERNAS.items():
        t, _, topo = trilhas[lado]
        # Ombros e quadris ficam simétricos: as duas pernas saem da mesma cintura.
        outra, _, par = trilhas[lado[0] + ("D" if lado[1] == "E" else "E")]
        t = Vector(((t.x + outra.x) / 2, (t.y - outra.y) / 2, (t.z + outra.z) / 2))
        ombro = Vector(((topo.x + par.x) / 2, math.copysign((abs(topo.y) + abs(par.y)) / 2, topo.y), altura(eb[a].head.z)))
        pe_vetor = (eb[p].tail - eb[p].head) * k
        frente = lado[0] == "D"
        # Pontos de dobra medidos nas silhuetas de repouso, em frações da altura do membro.
        h = ombro.z - t.z
        sinal = 1 if lado[1] == "E" else -1
        def ponto(dx, altura, lateral):
            return Vector((ombro.x + dx * h, ombro.y + sinal * lateral * h, t.z + altura * h))
        if frente:
            gato = especie == "gato"
            inicio = ponto(0.13 if gato else 0.15, 1.08, 0)
            junta = ponto(-0.04, 0.69, 0.01) if gato else ponto(-0.025, 0.66, 0.012)
            distal = ponto(0.075, 0.22, 0.04) if gato else ponto(0.045, 0.19, 0.025)
            esc = eb.new("Escapula" + lado[1])
            esc.parent = eb["Bone.001"]
            esc.head, esc.tail = ponto(-0.14 if gato else -0.105, 1.43, -0.04), inicio
            eb[a].parent = esc
        elif especie == "gato":
            inicio = ponto(0.035, 1.05, 0.04)
            junta = ponto(0.20, 0.63, 0.05)
            distal = ponto(-0.09, 0.35, 0.045)
        else:
            inicio = ponto(0.035, 1.05, 0.04)
            junta = ponto(0.18, 0.62, 0.055)
            distal = ponto(-0.09, 0.32, 0.065)
        metacarpo = eb.new(c)
        metacarpo.parent = eb[b]
        eb[p].parent = metacarpo
        eb[a].head, eb[a].tail = inicio, junta
        eb[b].head, eb[b].tail = junta, distal
        metacarpo.head, metacarpo.tail = distal, t
        eb[p].head, eb[p].tail = t, t + pe_vetor
        ik = {"DE": "IKFrontLeft", "DD": "IKFrontRight", "TE": "IKBackLeft", "TD": "IKBackRight"}[lado]
        eb[ik].head, eb[ik].tail = t, t + pe_vetor
    # A IA deixou uma pata de trás adiantada. Centraliza as duas solas
    # nos ossos simétricos antes de calcular os pesos. A correção se
    # dissipa acima do jarrete, sem deslocar o quadril nem a cauda.
    esquerda, direita = novas["TE"], novas["TD"]
    dx, dy = (esquerda[0] - direita[0]) / 2, (esquerda[1] + direita[1]) / 2
    jarrete = eb["TarsoE"].head.z
    inicio, fim = (0.42, 1.05) if especie == "gato" else (0.63, 1.40)
    for sinal, centro in ((1, esquerda), (-1, direita)):
        perna = (np.linalg.norm(P[:, :2] - centro[:2], axis=1) < 0.17 * m.altura) & (sinal * P[:, 1] > 0)
        w = np.clip((fim - P[perna, 2] / jarrete) / (fim - inicio), 0, 1)
        P[perna, :2] -= (w * w * (3 - 2 * w))[:, None] * np.array([sinal * dx, dy])
    cadeia = cauda(m)
    # Olho: o ponto do rosto visto de frente no afastamento e na altura medidos.
    afastamento, altura_olho, _, _ = OLHO_IA[especie]
    superficie = BVHTree.FromPolygons(P.tolist(), [list(f.vertices) for f in nova.data.polygons])
    centro = superficie.ray_cast(Vector((m.focinho + 1, afastamento, altura_olho)), Vector((-1, 0, 0)))[0]
    ponta = Vector(P[P[:, 0] > m.focinho - 0.01 * m.altura].mean(axis=0))
    face = {"centro": centro, "ponta": ponta}
    for n in CORPO.values():
        eb[n].head, eb[n].tail = antiga.mapear(eb[n].head, m), antiga.mapear(eb[n].tail, m)
    for n, h, t in zip(CAUDA, cadeia, cadeia[1:]):
        eb[n].head, eb[n].tail = h, t
    for b in eb:
        if b.name.endswith("_end"):
            pai = b.parent
            b.head, b.tail = pai.tail, pai.tail + (pai.tail - pai.head).normalized() * b.length * k
        if b.name in eixos_z:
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


def ajustar_pesos(rig, mesh, clipes):
    """Preserva a área das dobras ao exportar só quatro influências por vértice."""
    pesos = rig.pele.pontos[:, 3, :].T
    indices = np.argsort(-pesos, axis=1)[:, :4]
    w = np.take_along_axis(pesos, indices, axis=1)
    pos = pontos(mesh, rig.arm)
    inversas = np.array([m.inverted() for m in rig.rest.values()])
    poses = []
    rapidos = {"Walking", "Correr", "Trote", "Cocar", "Rolar", "Brincar", "Patinha"}
    for nome, (dur, fn) in clipes.items():
        for t in np.arange(0, dur, 0.05 if nome in rapidos else 0.15):
            M = rig.avaliar(fn(t))
            poses.append([M[n] for n in rig.pele.nomes])

    # Posição de cada vértice sob a ação isolada de cada um dos quatro ossos.
    A = (np.array(poses) @ inversas)[:, :, :3]
    D = np.empty((len(poses), len(pos), 4, 3))
    pontos4 = np.c_[pos, np.ones(len(pos))]
    for i in range(4):
        D[:, :, i] = np.einsum("snik,nk->sni", A[:, indices[:, i]], pontos4)

    # A normal transformada pelos ossos serve de referência. A projeção da
    # área sobre ela cai até zero quando a pele se comprime e inverte a face.
    mesh.data.calc_loop_triangles()
    faces = np.array([f.vertices[:] for f in mesh.data.loop_triangles])
    # No gato deitado, a dobra entre o ombro e o pescoço sobe até a nuca.
    limite = 2.52 if rig.gato else 2.35
    faces = faces[np.max(pos[faces, 2], axis=1) < limite]
    a, b, c = faces.T
    N = np.cross(pos[b] - pos[a], pos[c] - pos[a])
    area = np.linalg.norm(N, axis=1)
    rotacoes = A[:, :, :, :3].transpose(1, 0, 2, 3).reshape(len(inversas), -1)
    R = (pesos @ rotacoes).reshape(len(pos), -1, 3, 3)
    normais = np.einsum("fsij,fj->sfi", (R[a] + R[b] + R[c]) / 3, N / area[:, None])
    normais /= np.maximum(1e-5, np.linalg.norm(normais, axis=2, keepdims=True))

    ativos = w > 0
    for it in range(55):
        V = np.einsum("snik,ni->snk", D, w)
        N = np.cross(V[:, b] - V[:, a], V[:, c] - V[:, a])
        sinal = np.einsum("sfi,sfi->sf", N, normais) / area
        if it == 0:
            risco = sinal.min(0) < 0.42
            faces, normais, area = faces[risco], normais[:, risco], area[risco]
            a, b, c = faces.T
            sinal = sinal[:, risco]
        f = np.flatnonzero(sinal.min(0) < 0.18)
        if not len(f):
            break
        # Em cada face em risco, corrija a pose de maior compressão pelo
        # gradiente da área. Redistribua o peso só entre os ossos já ativos.
        s = sinal.argmin(0)[f]
        tr = faces[f]
        v = V[s[:, None], tr]
        oposta = np.roll(v, -1, axis=1) - np.roll(v, 1, axis=1)
        grad = np.cross(oposta, normais[s, f, None])
        g = np.einsum("fnik,fnk->fni", D[s[:, None], tr], grad)
        g -= (g * ativos[tr]).sum(2, keepdims=True) / ativos[tr].sum(2, keepdims=True)
        g *= ativos[tr]
        delta = np.clip((0.20 - sinal[s, f]) * area[f] / (np.sum(g * g, axis=(1, 2)) + 1e-9), 0, 2)
        dw = np.zeros_like(w)
        np.add.at(dw, tr, g * delta[:, None, None])
        w = np.maximum(w + 0.41 * dw, 0)
        w /= w.sum(1)[:, None]

    for v in mesh.data.vertices:
        if pos[v.index, 2] > limite:
            continue
        for g in list(v.groups):
            mesh.vertex_groups[g.group].remove([v.index])
        for i, valor in zip(indices[v.index], w[v.index]):
            if valor > 0:
                mesh.vertex_groups[rig.pele.nomes[i]].add([v.index], valor, "REPLACE")
    rig.pele = Pele(mesh, rig.arm, rig.rest)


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
    suavizar_dobras(mesh, arm, 30)
    rosto(mesh, arm, especie, **face)
    modelar_lingua(mesh, arm, especie == "gato")
    rig = Rig(arm, mesh)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    clipes = comportamentos(especie)
    ajustar_pesos(rig, mesh, clipes)
    mesh.shape_key_add(name="Basis")
    formas = {nome: rig.acomodar(mesh, nome, clipes[nome][1](2)) for nome in ("Sentar", "Descansar")}
    for nome, (dur, fn) in clipes.items():
        rig.gravar(nome, dur, fn, formas.get(nome))
    # No terreno irregular só é preciso consultar os pontos que chegam ao piso.
    atributo = mesh.data.attributes.new("_APOIO", "FLOAT", "POINT")
    atributo.data.foreach_set("value", rig.pele.apoios.astype(np.float32))
    arm.animation_data.action = bpy.data.actions["Idle"]
    if "previa" in OPCOES:
        previa(arm, clipes, especie, formas)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(PASTA, arquivo + ".glb"), export_format="GLB", export_animation_mode="ACTIONS", export_merge_animation="ACTION",
        export_frame_step=1, export_optimize_animation_size=True, export_apply=False, export_yup=True,
        export_texcoords=False, export_def_bones=False, export_attributes=True,
        export_vertex_color="ACTIVE", export_all_vertex_colors=True,
    )
    print("OK", arquivo, sorted(a.name for a in bpy.data.actions))
