"""Modelagem da NPC do Adote no Blender. Medidas em mm no repouso da armadura."""
import math
from math import cos, sin, pi, tau

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


ESCALA_MAO = 0.80
REDUCAO_COXA = 60
REDUCAO_CANELA = 80


def suave(t):
    t = min(max(t, 0), 1)
    return t*t*(3 - 2*t)


def cintura(x, y, z):
    # A blusa, a saia, a faixa e o short compartilham o mesmo molde sob o laço.
    a = math.atan2(x / 110, -(y + 74) / 85)
    t = (1190 - z) / 70
    return (107 + 15*t) * sin(a), -74 - (84 + 5*t) * cos(a)


def corpo(p):
    x, y, z = p
    lado, d = math.copysign(1, x), abs(x)
    if d > 565:
        pulso = Vector((lado*567.4, -91.5, 1444.2))
        p[:] = pulso + (p - pulso)*ESCALA_MAO
    elif d > 147:
        # Devolve volume nos dois lados do cotovelo e no antebraço.
        t = suave((d - 330) / 232)
        ganho = 0.10 * suave((d - 147) / 80) + 0.06 * math.exp(-((d - 354) / 60)**2)
        p.y += (y + 57 + 26*t) * ganho
        p.z += (z - 1443 + 5*t) * ganho
    elif z < 1250:
        t = suave((1250 - z) / 55)
        u, v = cintura(x, y, z)
        p.x += (u - x) * t
        p.y += (v - y) * t
    elif y < -120:
        # Arredonda a linha do top e tira a dobra horizontal do modelo Formal.
        t = suave((-y - 120) / 40) * suave((1440 - z) / 45) * suave((z - 1250) / 40)
        frente = -155 - 25 * math.exp(-((z - 1375) / 57)**2) + 0.0022*x*x
        p.y += (frente - y) * t * 0.88
        if z > 1450:
            p.z += 11 * suave((z - 1450) / 7) * suave((50 - d) / 25) * (d / 40)**2


def short(p):
    x, y, z = p
    # Mantém a barra dobrada, trazendo o comprimento para o meio da coxa.
    p.z += 69 * (1 - suave((z - 840) / 146))
    t = suave((z - 1045) / 70)
    u, v = cintura(x, y, z)
    p.x += (u - x) * t
    p.y += (v - y) * t
    p.z += 27 * suave((z - 1100) / 24)


def pernas(p):
    # A borda superior termina dentro da nova barra mesmo durante a corrida.
    p.z += 91 * suave((p.z - 745) / 90)
    # Afina em torno do eixo de cada perna. O volume da panturrilha fica
    # um pouco abaixo do joelho e desaparece antes da junção com o pé.
    z = p.z
    eixo = math.copysign(91 + 13*suave((z-300)/360), p.x)
    joelho = math.exp(-((z-552)/76)**2)
    canela = math.exp(-((z-448)/139)**2)
    t = suave((z-200)/140) * suave((900-z)/162)
    p.x -= (p.x-eixo) * t * (.045 + .065*canela + .062*joelho)
    p.y -= (p.y+58) * t * (.045 + .048*canela + .07*joelho)
    p.y += t * (3*canela - 8*joelho)


def pescoco(bm, o):
    """Continua a pele do tronco até dentro da mandíbula, sem emenda nos ombros."""
    mw = o.matrix_world
    inv = mw.inverted()
    borda = [e for e in bm.edges if e.is_boundary and
             all((mw @ v.co).z > 1.535 for v in e.verts)]
    if not borda:
        raise ValueError("Não foi encontrada a abertura do pescoço")
    pesos = bm.verts.layers.deform.verify()
    grupos = [o.vertex_groups[nome].index for nome in ("Chest", "Neck", "Head")]
    # Altura, raios lateral e frontal, centro e pesos de deformação.
    perfil = [(1533, 38, 37, -51, (.47, .48, .05)),
              (1545, 32, 32, -52, (.20, .65, .15)),
              (1564, 31, 32, -55, (.04, .54, .42)),
              (1585, 33, 34, -59, (0, .20, .80)),
              (1610, 30, 30, -60, (0, 0, 1))]
    angulos = {}
    for v in {v for e in borda for v in e.verts}:
        p = mw @ v.co
        angulos[v] = math.atan2(p.x, -p.y - .051)
    for i, (z, rx, ry, cy, w) in enumerate(perfil):
        if i:
            novas = {v: bm.verts.new(v.co) for v in angulos}
            proxima = []
            for e in borda:
                loop = e.link_loops[0]
                a, b = loop.vert, loop.link_loop_next.vert
                f = bm.faces.new((b, a, novas[a], novas[b]))
                f.material_index = loop.face.material_index
                proxima.append(bm.edges.get((novas[a], novas[b])))
            angulos = {novas[v]: a for v, a in angulos.items()}
            borda = proxima
        for v, a in angulos.items():
            v.co = inv @ (Vector((rx*sin(a), cy-ry*cos(a), z)) / 1000)
            v[pesos].clear()
            for grupo, valor in zip(grupos, w):
                if valor:
                    v[pesos][grupo] = valor


def suavizar(o, molde):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    if o.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    mw = o.matrix_world
    inv = mw.inverted()
    bm = bmesh.new()
    bm.from_mesh(o.data)
    if molde:
        for v in bm.verts:
            p = (mw @ v.co) * 1000
            molde(p)
            v.co = inv @ (p / 1000)
    # O tecido ocupa também o antigo slot do cinto da Formal.
    if o.name == "Corpo":
        pescoco(bm, o)
        tecido = o.data.materials.find("Roupa")
        for f in bm.faces:
            if o.data.materials[f.material_index].name == "Roupa":
                f.material_index = tecido
    for e in bm.edges:
        e.smooth = True
    for f in bm.faces:
        f.smooth = True
    bmesh.ops.join_triangles(bm, faces=list(bm.faces), cmp_materials=True,
                             angle_face_threshold=0.65, angle_shape_threshold=0.85)
    # As bordas de encaixe no pescoço e nos tornozelos não podem encolher.
    vincos = bm.edges.layers.float.new("crease_edge")
    for e in bm.edges:
        if e.is_boundary:
            e[vincos] = 1.0
    bm.to_mesh(o.data)
    bm.free()
    mod = o.modifiers.new("Curvas", "SUBSURF")
    mod.levels = 1
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    o.select_set(False)
    if o.name == "Corpo":
        # Suaviza a curva da cava e as transições entre os anéis da blusa.
        bm = bmesh.new()
        bm.from_mesh(o.data)
        regiao = []
        for v in bm.verts:
            x, y, z = (mw @ v.co)*1000
            if abs(x) < 132 and y < -87 and 1280 < z < 1480:
                regiao.append(v)
        for _ in range(3):
            bmesh.ops.smooth_vert(bm, verts=regiao, factor=0.44, use_axis_x=True,
                                  use_axis_y=True, use_axis_z=True)
        bm.to_mesh(o.data)
        bm.free()


def pesos_cintura(z):
    t = suave((z - 1070) / 185)
    return {"Abdomen": 0.40 + 0.44*t, "Body": 0.60 - 0.60*t, "Torso": 0.16*t}


def ajustar_pesos(o):
    # O pack prendia parte da cintura às coxas e a frente do top aos ombros.
    for v in o.data.vertices:
        x, y, z = (o.matrix_world @ v.co) * 1000
        if 250 < abs(x) < 425:
            # Os dois lados do cotovelo se dobram juntos, sem um vinco no osso.
            lado = ".L" if x > 0 else ".R"
            t = suave((abs(x)-265)/146)
            o.vertex_groups["UpperArm"+lado].add([v.index], 1-t, "REPLACE")
            o.vertex_groups["LowerArm"+lado].add([v.index], t, "REPLACE")
            continue
        if abs(x) > 144 or z > 1440:
            continue
        if z < 1245:
            t = suave((1245 - z) / 53) * suave((z - 1040) / 67)
            pesos = pesos_cintura(z)
        else:
            t = suave((1440-z)/65) * suave((z-1245)/34) * suave((-y-100)/50)
            u = suave((z - 1280) / 144)
            pesos = {"Chest": u, "Torso": 1-u}
        if t <= 0:
            continue
        valores = {o.vertex_groups[g.group].name: g.weight * (1-t) for g in v.groups}
        for nome, w in pesos.items():
            valores[nome] = valores.get(nome, 0) + w*t
        for nome, w in valores.items():
            grupo = o.vertex_groups.get(nome) or o.vertex_groups.new(name=nome)
            if w > 0.0001:
                grupo.add([v.index], w, "REPLACE")
            else:
                grupo.remove([v.index])


class Costura:
    """Geometria em repouso na própria peça, com pesos para os mesmos ossos."""
    def __init__(self, o, material, nova=False):
        self.o, self.material = o, material
        self.inv = o.matrix_world.inverted()
        self.bm = bmesh.new()
        if not nova:
            self.bm.from_mesh(o.data)
        self.pesos = self.bm.verts.layers.deform.verify()
        self.uv = self.bm.loops.layers.uv.verify()
        self.indices = {m.name: i for i, m in enumerate(o.data.materials)}

    def ponto(self, p, pesos):
        v = self.bm.verts.new(self.inv @ (Vector(p) / 1000))
        for nome, w in pesos.items():
            if w > 0:
                g = self.o.vertex_groups.get(nome) or self.o.vertex_groups.new(name=nome)
                v[self.pesos][g.index] = w
        return v

    def face(self, vs, mat, coords=None):
        if mat not in self.indices:
            self.indices[mat] = len(self.o.data.materials)
            self.o.data.materials.append(self.material(mat))
        f = self.bm.faces.new(vs)
        f.smooth = True
        f.material_index = self.indices[mat]
        if coords:
            for loop, uv in zip(f.loops, coords):
                loop[self.uv].uv = uv

    def faixa(self, aneis, mat):
        for a, b in zip(aneis, aneis[1:]):
            for i in range(len(a)):
                j = (i+1) % len(a)
                self.face([a[i], a[j], b[j], b[i]], mat)

    def fechar(self):
        self.bm.normal_update()
        self.bm.to_mesh(self.o.data)
        self.bm.free()


    def oval(self, centro, dimensoes, mat, pesos, n=10, h=6):
        centro = Vector(centro)
        rx, ry, rz = dimensoes
        a = self.ponto(centro - Vector((0, 0, rz)), pesos)
        b = self.ponto(centro + Vector((0, 0, rz)), pesos)
        aneis = []
        for k in range(1, h):
            t = pi*(k/h - 0.5)
            aneis.append([self.ponto(centro + Vector((rx*cos(t)*cos(j*tau/n),
                         ry*cos(t)*sin(j*tau/n), rz*sin(t))), pesos) for j in range(n)])
        self.faixa(aneis, mat)
        for j in range(n):
            self.face([a, aneis[0][(j+1)%n], aneis[0][j]], mat)
            self.face([b, aneis[-1][j], aneis[-1][(j+1)%n]], mat)

    def cordao(self, pontos, raio, mat, ciclo=False, n=6):
        aneis = []
        eixo = Vector((0, -1, 0))
        for i, (p, pesos) in enumerate(pontos):
            a = pontos[i-1][0] if ciclo or i else p
            b = pontos[(i+1)%len(pontos)][0] if ciclo or i+1<len(pontos) else p
            t = (b-a).normalized()
            u = t.cross(eixo).normalized() if abs(eixo.dot(t)) < .999 else t.orthogonal().normalized()
            eixo = u.cross(t).normalized()
            aneis.append([self.ponto(p + raio*(eixo*cos(j*tau/n) + u*sin(j*tau/n)), pesos)
                          for j in range(n)])
        if ciclo:
            aneis.append(aneis[0])
        self.faixa(aneis, mat)


def vies(m):
    """Percorre os três contornos da regata mantendo os pesos da costura."""
    me = m.o.data
    adj = {}
    for e in m.bm.edges:
        materiais = {me.materials[f.material_index].name for f in e.link_faces}
        if materiais == {"Pele", "Roupa"}:
            a, b = (v.index for v in e.verts)
            adj.setdefault(a, []).append(b)
            adj.setdefault(b, []).append(a)
    while adj:
        i = min(adj)
        pontos = []
        while i in adj:
            v = me.vertices[i]
            pesos = {m.o.vertex_groups[g.group].name: g.weight for g in v.groups}
            pontos.append(((m.o.matrix_world @ v.co)*1000, pesos))
            i = next((j for j in adj.pop(i) if j in adj), None)
        if len(pontos) > 3:
            m.cordao(pontos, 3.7, "Vies", ciclo=True)


def cintura_laco(m):
    # Faixa de tecido franzida, amarrada à esquerda da personagem.
    aneis = []
    for z, folga in [(1117,-6), (1113,1), (1114,5), (1119,7), (1133,5), (1141,8),
                     (1157,4), (1169,5), (1175,3), (1177,-2), (1175,-11)]:
        anel = []
        for i in range(48):
            a = tau*i/48
            h = z + 4*sin(2*a) + 3*sin(a+0.4)
            t = (1190 - h)/70
            x = (107 + 15*t + folga)*sin(a)
            y = -74 - (84 + 5*t + folga)*cos(a)
            anel.append(m.ponto((x, y, h), pesos_cintura(h)))
        aneis.append(anel)
    m.faixa(aneis, "Laco")
    centro = Vector((57, -163, 1151))
    pesos = pesos_cintura(1151)
    tangente = Vector((.901, .434, 0))
    frente = Vector((.434, -.901, 0))
    vertical = Vector((0, 0, 1))
    for lado in (-1, 1):
        aneis = []
        # Fitas de pontas soltas, seguindo a abertura da saia.
        for x, z, largura, avanco in [(0,0,9,2),(12,20,13,10),(25,46,15,15),
                                       (30,71,16,23),(40,96,15,34),(48,108,13,41)]:
            p = centro + tangente*(lado*x) - vertical*(z*(1 if lado < 0 else .80)) + frente*avanco
            aneis.append([m.ponto(p + tangente*(largura*cos(k*tau/8))
                                  + frente*(3.7*sin(k*tau/8) + 2*cos(2*k*tau/8)), pesos)
                          for k in range(8)])
        m.faixa(aneis, "Laco")
        m.face(aneis[-1], "Laco")
        # As duas abas do laço se dobram sobre o nó.
        aneis = []
        for x, z, altura, avanco, esp in [(6,0,8,9,5),(25,5,18,14,9),(43,11,23,15,12),
                                         (56,15,23,16,12),(62,16,18,16,9),(65,17,10,16,5)]:
            p = centro + tangente*(lado*x) + vertical*(z + lado*x*.06) + frente*avanco
            aneis.append([m.ponto(p + vertical*(altura*cos(k*tau/10))
                                  + frente*(esp*sin(k*tau/10)+2*cos(2*k*tau/10)), pesos)
                          for k in range(10)])
        if lado < 0:
            aneis.reverse()
        m.faixa(aneis, "Laco")
        m.face(aneis[-1] if lado > 0 else aneis[0][::-1], "Laco")
    m.oval(centro+frente*20, (15,14,17), "Laco", pesos)
    m.oval(centro+frente*33, (6.5,5,6.5), "Ouro", pesos)


def superficie(o):
    """Projeta aviamentos sobre a peça e interpola os pesos do triângulo tocado."""
    me = o.data
    pts = [(o.matrix_world @ v.co)*1000 for v in me.vertices]
    tris = [tuple(f.vertices) for f in me.loop_triangles]
    bvh = BVHTree.FromPolygons(pts, tris, all_triangles=True)

    def projetar(origem, direcao, folga):
        direcao = Vector(direcao).normalized()
        p, _, i, _ = bvh.ray_cast(Vector(origem), direcao)
        if p is None:
            raise ValueError(f"Fora da peça {o.name} em {origem}")
        a, b, c = tris[i]
        pesos = {}
        for j, k, l in [(a,b,c), (b,c,a), (c,a,b)]:
            area = (pts[k]-p).cross(pts[l]-p).length
            for g in me.vertices[j].groups:
                nome = o.vertex_groups[g.group].name
                pesos[nome] = pesos.get(nome, 0) + area*g.weight
        soma = sum(pesos.values())
        return p - direcao*folga, {k:w/soma for k,w in pesos.items()}
    return projetar


def colar(m):
    projetar = superficie(m.o)
    corrente = []
    for i in range(-24, 24):
        a = pi*i/24
        z = 1491 + 43*math.sin(min(abs(a), pi/2))**1.35
        corrente.append(projetar((0, -50, z), (sin(a), -cos(a), 0), -2.5))
    m.cordao(corrente, 1.6, "Ouro", ciclo=True)
    # Medalha de patinha, com relevo em esmalte verde-mar.
    p, pesos = projetar((0,-300,1479), (0,1,0), 6)
    m.oval(p+Vector((0,3,13)), (3.1,3,4.7), "Ouro", pesos, 8, 5)
    m.oval(p, (14, 5, 14), "Ouro", pesos, 16)
    m.oval(p+Vector((0,-2,-.8)), (11.7,4.3,11.6), "Vies", pesos, 16)
    for x, z, r in [(-6,2,1.9),(-2.2,5,2),(2.2,5,2),(6,2,1.9),(0,-3.2,4.3)]:
        m.oval(p+Vector((x, -6+z*.36, z)), (r, 1.9, r), "Perola", pesos, 7, 4)


def pulseira(m):
    pesos = {"LowerArm.R":1}
    fio = []
    for i in range(16):
        a = tau*i/16
        centro = (-527, -79 + 30*cos(a), 1438 + 27*sin(a))
        fio.append((Vector(centro), pesos))
        mat = ["Vies","Perola","Laco","Ouro"][i%4]
        m.oval(centro, (6.8,6.4,6.4), mat, pesos, 8, 5)
    m.cordao(fio, 2.3, "Ouro", ciclo=True, n=4)


def sandalias(m):
    projetar = superficie(m.o)
    for lado in (-1, 1):
        # Tira que contorna o tornozelo e caminhos cruzados no peito do pé.
        for z, mat, raio in [(122, "Sandalia", 6), (132, "Ouro", 2)]:
            pontos = []
            for i in range(24):
                a = tau*i/24
                dx, dy = sin(a), -cos(a)
                pontos.append(projetar((lado*86+72*dx, -51+72*dy, z), (-dx,-dy,0), 2))
            m.cordao(pontos, raio, mat, ciclo=True)
        for sentido in (-1, 1):
            pontos = []
            for i in range(21):
                t = (i-10)/10
                y = -141 + sentido*36*t
                a = 1.73*t
                dx, dz = sin(a), cos(a)
                pontos.append(projetar((lado*92+85*dx,y,26+85*dz), (-dx,0,-dz), 1.6))
            m.cordao(pontos, 5.6, "Sandalia")
        p, pesos = projetar((lado*92, -141, 120), (0,0,-1), 6)
        m.oval(p, (9,9,6), "Ouro", pesos)


def saia(o, material):
    # Molde evasê, com a mesma curva na cintura do top. Os últimos anéis
    # dobram para dentro para dar espessura à bainha.
    m = Costura(o, material, nova=True)
    n = 96
    aneis = []
    perfil = [(1152, 114, 84), (1120, 123, 90), (1080, 146, 99),
              (1030, 166, 115), (975, 183, 129), (915, 196, 140),
              (850, 207, 151), (785, 222, 163), (732, 239, 174),
              (706, 247, 179), (702, 247, 179), (701, 243, 175), (715, 239, 171)]
    for z, rx, ry in perfil:
        anel = []
        t = suave((1150 - z) / 458)
        for i in range(n):
            a = tau * (i/n - 0.5)
            dobra = (sin(10*a + 0.6*t) + 0.4*cos(6*a-0.45) + 0.18*sin(20*a)) * (1 + 11*t)
            x = (rx + dobra) * sin(a)
            y = -74 + 6*t - (ry + dobra) * cos(a)
            altura = z + t*(6*sin(5*a) + 4*cos(10*a) - 16*cos(a))
            perna = suave((1110-z) / 274)
            esquerda = suave((x + 87) / 174)
            pesos = {"Body": (1-perna)*0.60, "Abdomen": (1-perna)*0.40,
                     "UpperLeg.L": perna*esquerda, "UpperLeg.R": perna*(1-esquerda)}
            anel.append(m.ponto((x, y, altura), pesos))
        aneis.append(anel)
    for k, (a, b) in enumerate(zip(aneis, aneis[1:])):
        v0, v1 = [(perfil[i][0] - 695)/465 for i in (k, k+1)]
        for i in range(n):
            j = (i+1) % n
            u0, u1 = 3*i/n, 3*(i+1)/n
            m.face([b[i], b[j], a[j], a[i]], "SaiaFloral",
                   [(u0,v1), (u1,v1), (u1,v0), (u0,v0)])
    m.fechar()


def bolsos(m):
    projetar = superficie(m.o)
    for lado in (-1,1):
        pontos = []
        for i in range(14):
            t = i/13
            a = .52 + .87*t
            dx, dy = lado*sin(a), -cos(a)
            z = 1096 - 90*(1-(1-t)**1.8)
            pontos.append(projetar((dx*235, -65+dy*235, z), (-dx,-dy,0), 1))
        m.cordao(pontos, 2.4, "Barra")
        for i in (0,-1):
            p, w = pontos[i]
            m.oval(p, (5,5,5), "Ouro", w, 8, 5)


def acabamento(o):
    # O glTF do jogo usa quatro influências por vértice. A suavização
    # interpola também os pesos, então normalizamos depois dos últimos ajustes.
    me = o.data
    cores = me.color_attributes.new(name="Tons", type="BYTE_COLOR", domain="POINT")
    me.color_attributes.active_color = cores
    pele = {i for f in me.polygons if me.materials[f.material_index].name == "Pele" for i in f.vertices}
    for v in me.vertices:
        if len(v.groups) > 4:
            grupos = sorted([(g.weight,g.group) for g in v.groups], reverse=True)
            total = sum(w for w, _ in grupos[:4])
            for i, (w, grupo) in enumerate(grupos):
                if i < 4:
                    o.vertex_groups[grupo].add([v.index], w/total, "REPLACE")
                else:
                    o.vertex_groups[grupo].remove([v.index])
        cor = (1,1,1,1)
        if v.index in pele:
            x, y, z = (o.matrix_world @ v.co)*1000
            # Calor nas articulações, sombra sob o queixo e na borda das peças.
            rubor = sombra = 0
            if o.name == "Corpo":
                rubor = .16*math.exp(-((abs(x)-343)/55)**2) + .19*suave((abs(x)-570)/185)
                sombra = .30*suave((z-1508)/65)*suave((90-abs(x))/55)
            if o.name == "Pernas":
                rubor = .19*math.exp(-((z-553)/62)**2)*suave((-y-38)/70)
                sombra = .15*suave((z-787)/100)
            if o.name == "Pes":
                rubor = .16*suave((106-z)/75)
            cor = (1-sombra, 1-sombra-rubor, 1-sombra-rubor*.67, 1)
        cores.data[v.index].color = cor


def tornozelos(pecas):
    # Mesma normal nos dois lados da junção entre perna e pé.
    bordas = {}
    for o in pecas:
        for v in o.data.vertices:
            p = (o.matrix_world @ v.co) * 1000
            if 177 < p.z < 184:
                bordas.setdefault(tuple(round(q, 1) for q in p), []).append(v.normal.copy())
    for o in pecas:
        normais = [v.normal.copy() for v in o.data.vertices]
        for v in o.data.vertices:
            p = (o.matrix_world @ v.co) * 1000
            par = bordas.get(tuple(round(q, 1) for q in p))
            if par and len(par) == 2:
                normais[v.index] = (par[0]+par[1]).normalized()
        o.data.normals_split_custom_set_from_vertices(normais)


def modelar(pecas, material):
    for nome, molde in [("Corpo", corpo), ("Short", short), ("Pernas", pernas), ("Pes", None)]:
        suavizar(pecas[nome], molde)
    for nome in ("Corpo", "Short"):
        ajustar_pesos(pecas[nome])
    saia(pecas["Saia"], material)
    m = Costura(pecas["Corpo"], material)
    vies(m)
    cintura_laco(m)
    colar(m)
    pulseira(m)
    m.fechar()
    m = Costura(pecas["Short"], material)
    bolsos(m)
    m.fechar()
    m = Costura(pecas["Pes"], material)
    sandalias(m)
    m.fechar()

    for nome in ("Corpo", "Pernas", "Pes", "Short"):
        acabamento(pecas[nome])

    # Redimensiona também as falanges no repouso para que os dedos
    # fechem sobre a palma na corrida sem desalinhar as articulações.
    arm = pecas["Corpo"].parent
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for lado in ("L", "R"):
        pulso = arm.data.edit_bones["Wrist." + lado]
        p = pulso.head.copy()
        for b in pulso.children_recursive:
            b.head = p + (b.head-p)*ESCALA_MAO
            b.tail = p + (b.tail-p)*ESCALA_MAO
    bpy.ops.object.mode_set(mode="OBJECT")


def ajustar_passos(arm, pes, vertical):
    """Os pés são filhos de Root. Transfere a eles a mudança da posição dos tornozelos."""
    cena = bpy.context.scene
    deps = bpy.context.evaluated_depsgraph_get()
    ossos = arm.pose.bones
    corpo = ossos["Body"]
    lados = (".L", ".R")
    # Algumas ações omitem os canais constantes. Restaura a pose importada
    # para que esses ossos não herdem o último quadro da ação anterior.
    repouso = {b.name: b.matrix_basis.copy() for b in ossos}
    sola = {lado: [v.index for v in pes.data.vertices
                   if ((pes.matrix_world @ v.co).x > 0) == (lado == ".L")] for lado in lados}
    mundo = arm.matrix_world.to_3x3()
    local = {b.name: b.bone.matrix_local.to_3x3().inverted() for b in ossos}
    for acao in bpy.data.actions:
        arm.animation_data.action = acao
        for b in ossos:
            b.matrix_basis = repouso[b.name]
        quadros = []
        for frame in range(int(acao.frame_range[0]), int(acao.frame_range[1])+1):
            cena.frame_set(frame)
            malha = pes.evaluated_get(deps)
            alturas = {}
            ajustes = {}
            for lado in lados:
                # Em repouso o pé permanece no lugar. Com a perna dobrada,
                # cada segmento devolve parte da redução ao longo do seu eixo.
                delta = -vertical * (REDUCAO_COXA + REDUCAO_CANELA)
                for nome, mm in (("UpperLeg", REDUCAO_COXA), ("LowerLeg", REDUCAO_CANELA)):
                    osso = ossos[nome+lado]
                    delta += osso.matrix.to_3x3() @ local[osso.name] @ (vertical*mm)
                ajustes[lado] = delta
                alturas[lado] = min((malha.matrix_world @ malha.data.vertices[i].co).z
                                    for i in sola[lado])
            # Um pé de apoio na caminhada. Na corrida há também uma fase aérea.
            alvo = max(.001, min(alturas.values())*.86) if acao.name == "Run" else .001
            apoio = min(alturas[lado] + (mundo @ ajustes[lado]).z for lado in lados)
            subir = vertical * ((alvo-apoio)*1000)
            posicoes = {corpo.name: corpo.location + local[corpo.name] @ subir}
            for lado in lados:
                pe = ossos["Foot"+lado]
                posicoes[pe.name] = pe.location + local[pe.name] @ (ajustes[lado]+subir)
            quadros.append((frame, posicoes))
        # Só grava depois da amostragem para não alterar a interpolação original.
        for frame, posicoes in quadros:
            for nome, pos in posicoes.items():
                osso = ossos[nome]
                osso.location = pos
                osso.keyframe_insert("location", frame=frame)
        for lado in lados:
            pe = ossos["Foot"+lado]
            if acao.name in ("Idle", "Wave", "Interact"):
                pe.keyframe_insert("rotation_quaternion", frame=quadros[0][0])
    arm.animation_data.action = bpy.data.actions["Idle"]
    for b in ossos:
        b.matrix_basis = repouso[b.name]
    cena.frame_set(0)


def encurtar_pernas(pecas):
    """Aplica a proporção final depois das costuras, das texturas e do rosto."""
    arm = pecas["Corpo"].parent
    vertical = arm.matrix_world.to_3x3().inverted() @ Vector((0, 0, .001))
    ajustar_passos(arm, pecas["Pes"], vertical)
    total = REDUCAO_COXA + REDUCAO_CANELA
    joelho, quadril = [(arm.matrix_world @ arm.data.bones[n].head_local).z*1000
                       for n in ("LowerLeg.L", "UpperLeg.L")]
    for nome, o in pecas.items():
        if nome == "Pes":
            continue
        baixo = o.matrix_world.to_3x3().inverted() @ Vector((0, 0, -.001))
        for v in o.data.vertices:
            z = (o.matrix_world @ v.co).z*1000
            if z < joelho:
                # O anel compartilhado com o pé está entre 179 e 182 mm.
                queda = REDUCAO_CANELA * max(0, (z-185)/(joelho-185))
            else:
                queda = REDUCAO_CANELA + REDUCAO_COXA * min(1, (z-joelho)/(quadril-joelho))
            v.co += baixo * queda
        o.data.update()
    tornozelos((pecas["Pernas"], pecas["Pes"]))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    corpo = arm.data.edit_bones["Body"]
    for b in [corpo, *corpo.children_recursive]:
        queda = REDUCAO_CANELA if b.name.startswith("LowerLeg.") else total
        b.translate(-vertical * queda)
    bpy.ops.object.mode_set(mode="OBJECT")


def estampa(u, v, srgb, trama):
    """Estampa de hibiscos em três repetições ao redor da saia, com bainha tecida."""
    t = np.clip((v - 0.08)/0.75, 0, 1)[..., None]
    cor = srgb("#0d706e")*(1-t) + srgb("#32ab99")*t

    def pintar(mascara, tom):
        cor[:] += (srgb(tom) - cor)*np.clip(mascara, 0, 1)[..., None]

    def folha(cx, cy, ang, tam, tom):
        x, y = u-cx, v-cy
        a = (x*cos(ang) + y*sin(ang))/tam
        b = (y*cos(ang) - x*sin(ang))/tam - 0.1*a*a
        pintar((1 - a*a - 3.6*np.abs(b))*14, tom)
        pintar((1 - a*a - 42*np.abs(b))*5, "#318d7d")

    def flor(cx, cy, raio, ang, tom):
        x, y = (u-cx)/raio, (v-cy)/raio
        r = np.hypot(x, y)
        fase = np.arctan2(y, x) + 0.27*r + ang
        petala = (fase + pi/5) % (tau/5) - pi/5
        d = ((r*np.cos(petala)-0.52)/0.52)**2 + (r*np.sin(petala)/0.34)**2
        pintar((1-d)*raio*120, tom)
        pintar((0.48-r)*3, "#ffab59")
        pintar((0.21-r)*raio*400, "#f9b12f")
        pintar((0.11-np.hypot(x+0.05, y-0.04))*raio*360, "#fff5c9")

    for x, y, a, r in [(0.08,.19,.6,.074),(.26,.25,-.82,.10),(.32,.32,.88,.072),
                       (.53,.22,.32,.085),(.66,.17,-.26,.084),(.82,.26,1.03,.088),
                       (.90,.19,.51,.075),(.68,.37,.32,.06),(.04,.38,-.57,.047)]:
        folha(x, y, a, r, "#83d4ac")
        folha(x+.02, y-.038, a-1.16, r*.73, "#50b298")
    for x, y, r, a, tom in [(.151,.268,.099,.7,"#fff1ca"),(.398,.191,.067,.4,"#ff7862"),
                           (.58,.306,.080,.2,"#fff5d6"),(.775,.182,.069,.9,"#fff0c0"),
                           (.913,.328,.046,.34,"#ff8061")]:
        flor(x,y,r,a,tom)
    for i, (x, y, r) in enumerate([(.07,.52,.025),(.28,.42,.035),(.45,.63,.026),
                                   (.74,.505,.032),(.92,.69,.024),(.23,.80,.022)]):
        flor(x, y, r, i, "#fff5d8")
    for y, w in [(.053,.014), (.094,.004)]:
        pintar((w-np.abs(v-y))*400, "#fff1cd")
    pintar((.026 - np.abs(v-.028))*400, "#155f65")
    return cor * trama(125, 0.035)[..., None]
