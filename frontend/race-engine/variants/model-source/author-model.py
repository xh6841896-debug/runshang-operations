"""导出天都峰舞台网格：公开高程打底，以实拍为参照补岩脊和岩壁。"""

from bisect import bisect_right
import json
from math import atan2, cos, exp, hypot, pi, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Vector, noise


ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT/'terrain.json').read_text(encoding='utf-8'))
SAMPLES = DATA['samples']
ATTRIBUTION = ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus '
               'Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union '
               'and ESA; all rights reserved')
SCALE = 43

# 窄脊位置以公开照片机位为参照，从西北肩部连到主峰。控制高度和宽度用于美术建模。
CREST = ((-88,76,1690,22),(-57,51,1706,15),(-30,27,1720,10),(-10,8,1729,6.5),
         (6,5,1738,8),(26,0,1750,16),(48,-12,1745,19),(66,-31,1729,21))
# 裸岩凸脊按实际山面的走向集中在上半坡，底部以完整的高程轮廓为主。
ROCK_RIBS = (
    (-121,41,-.42,70,23,21),(-91,94,.6,54,20,17),(-60,108,.94,52,13,19),
    (-97,-22,-.61,62,18,25),(-54,-38,-.94,54,22,24),(-13,-61,1.23,63,19,25),
    (36,-75,1.15,53,18,25),(76,-91,.95,71,21,19),(103,-22,.15,65,20,21),
    (102,41,-.42,64,19,22),(63,82,-.8,57,18,19),(6,94,1.38,57,17,16),
    (43,-15,.1,38,23,23),(-2,-17,-.55,31,19,14),(16,21,.21,31,19,13),
)
GULLIES = (
    (-111,-27,-.53,95,14,24),(-63,-82,-.94,92,16,22),(-7,-106,1.14,88,17,21),
    (58,-119,.93,111,22,22),(112,-72,.43,99,14,19),(114,42,.36,85,15,22),
    (49,99,-.90,91,15,19),(-26,116,1.15,88,18,20),(-116,87,.50,81,17,23),
)

# 从玉屏方向的全景照提取大岩壁的折线。每组为画面横向位置、岩缘相对高程、岩面前探距离。
# 右肩向下后再抬起一块突岩，根部保持在同一片山体中。
CLIFF_EDGE = (
    (-180,1520,30),(-152,1598,41),(-124,1675,48),(-106,1702,56),
    (-88,1730,54),(-68,1749,41),(-53,1762,47),(-38,1770,54),
    (-22,1762,50),(-8,1767,46),(9,1758,52),(29,1743,58),
    (48,1728,64),(64,1703,72),(79,1697,77),(91,1671,72),
    (105,1661,81),(115,1694,93),(127,1687,100),(138,1645,97),
    (156,1599,98),(180,1524,106),
)


def mix(a,b,t):
    return a+(b-a)*t


def smooth(t):
    t = min(1,max(0,t))
    return t*t*(3-2*t)


def cubic(a,b,c,d,t):
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))


def elevation(x,y):
    """在原始高程网格内插值，保留真实山体的山脊、鞍部和两侧坡向。"""
    u,v = x/DATA['grid_m_east']+21,21-y/DATA['grid_m_north']
    j,i = int(u),int(v)
    tx,ty = u-j,v-i
    rows = [cubic(*row[j-1:j+3],tx) for row in SAMPLES[i-1:i+3]]
    return cubic(*rows,ty)


def bands(records):
    return [(x,y,cos(angle),sin(angle),length,width,strength) for x,y,angle,length,width,strength in records]


RIBS,CUTS = bands(ROCK_RIBS),bands(GULLIES)


def crest_height(x,y,base):
    """窄脊的两侧先压低，再塑出相接的石背；越过主脊两端时自然并回高程基底。"""
    guide_x = min(CREST[-1][0],max(CREST[0][0],x))
    index = min(len(CREST)-2,max(0,bisect_right(CREST,(guide_x,))-1))
    a,b = CREST[index:index+2]
    t = (guide_x-a[0])/(b[0]-a[0])
    # 用连续的脊线剖面，避免相邻控制段在等距分界处产生锯齿。
    distance = hypot(x-guide_x,.82*(y-mix(a[1],b[1],t)))
    width = mix(a[3],b[3],t)
    height = mix(a[2],b[2],t)
    shoulder = max(0,1-((sqrt(distance*distance+1.5**2)-1.5)/(width*3.2))**.79)
    desired = mix(base-8,height,shoulder)
    return mix(desired,base,smooth((distance-15)/25))


def noise_at(x,y,z):
    return noise.noise(Vector((x,y,z)),noise_basis='PERLIN_ORIGINAL')


def granite_face(x,y,base):
    """用不同斜率塑出迎面陡壁和较平缓的峰帽，并让断裂沿裸岩伸展。"""
    u = -.628*x-.778*y
    if not CLIFF_EDGE[0][0] < u < CLIFF_EDGE[-1][0]:
        return base
    v = -.778*x+.628*y
    index = bisect_right(CLIFF_EDGE,(u,))-1
    a,b = CLIFF_EDGE[index:index+2]
    t = (u-a[0])/(b[0]-a[0])
    top = mix(a[1],b[1],t) + 3*noise_at(u*.11,.7,2.6)
    rim = mix(a[2],b[2],t) + 4.6*noise_at(u*.052,.38,1.9)
    span = v-rim
    if span > 0:
        # 陡壁下段向外放坡，接回实测山脚；短而错开的石缝只落在岩面中段。
        slab = top-4.9*min(span,31)-1.23*max(0,span-31)
        grain = noise_at(u*.095,span*.028,4.1)
        ledge = 6*noise_at(u*.032,span*.081,3.2)
        slab += (7*grain+ledge)*smooth(span/12)
    else:
        slab = top+1.55*span
    edge = smooth((180-abs(u))/31)
    # 保留原始地势，只抬起被 DEM 平滑掉的崖壁。交界抹成连续岩面。
    lift = max(0,slab-base)*edge
    return base+lift*smooth(lift/12)


def surface(x,y):
    """细化采用定向断裂和局部岩片。大体积来自高程，近景岩面直接进入网格。"""
    original = elevation(x,y)
    height = original
    if abs(x) < 260 and abs(y) < 225:
        for cx,cy,dx,dy,length,width,strength in RIBS:
            u,v = ((x-cx)*dx+(y-cy)*dy)/length,((y-cy)*dx-(x-cx)*dy)/width
            metric = abs(u)**2.6+abs(v+.13*u)**2.3
            if metric < 1.35:
                height += strength*(1-smooth((metric-.12)/1.23))*(.86+.14*u)
        for cx,cy,dx,dy,length,width,strength in CUTS:
            u,v = ((x-cx)*dx+(y-cy)*dy)/length,((y-cy)*dx-(x-cx)*dy)/width
            if abs(u) < 1.3 and abs(v) < 2.5:
                height -= strength*(1-smooth(abs(u)/1.3))*exp(-(v+.16*sin(u*3))**2)
    height = granite_face(x,y,height)
    if -140 < x < 122 and -84 < y < 130:
        height = crest_height(x,y,height)
    exposed = smooth((original-1340)/235)
    # 三层岩面起伏分别用于大崖壁、碎裂边和石面颗粒，脊线仍可在远处读清。
    large = noise_at(x*.024+y*.011,y*.033,original*.012)
    fractured = noise_at(x*.073-y*.013,y*.054,original*.034)
    grain = noise_at(x*.161,y*.187,original*.079)
    # 两组交错的花岗岩节理刻进几何，局部形成断面和岩板边缘。空间噪声切断节理，
    # 避免把同一道等距条纹绕满山体；强度只在露岩区抬高，主峰和鞍部轮廓保持连贯。
    bedding = abs(sin(pi*(.031*x-.047*y+.063*height+.74*large)))
    joints = abs(sin(pi*(.083*x+.029*y-.021*height+.68*fractured)))
    blocks = smooth((noise_at(x*.026,y*.019,height*.016)+.28)/.48)
    relief = exposed*blocks*(3.4*smooth(bedding/.52)-5.2*exp(-(bedding/.23)**2)
                             -2.5*exp(-(joints/.14)**2)+2.9*fractured)
    ravine = noise_at(x*.022+y*.038,y*.031-x*.009,height*.011)
    height += (2.3+exposed*7)*large + (1.2+exposed*4.5)*fractured + (1.0+exposed*1.6)*grain + relief
    height -= 10*exposed*smooth((.22-abs(ravine))/.22)*smooth((1585-height)/110)
    z = max(.08,(height-1270)/48)

    # 实景裁切只限外缘。接近地面时自然融入棚景，保留连体山脚和斜向主坡。
    xx,yy = x-8,y+9
    a = atan2(yy,xx)
    radius = sqrt((xx/466)**2+(yy/512)**2)/(1+.059*sin(3*a+.6)+.038*cos(5*a))
    edge = smooth((radius-.72)/.34)
    return mix(z,-.67,edge)


def make_model(name,side,material):
    """峰顶附近采样更密，白模源网格和浏览器预览共用同一套地形。"""
    axes = [2*i/(side-1)-1 for i in range(side)]
    coords = [.53*t+.47*t**3 for t in axes]
    xs,ys = [530*t for t in coords],[575*t for t in coords]
    points = [(x/SCALE,y/SCALE,surface(x,y)) for y in ys for x in xs]
    faces = [(i,i+1,i+side+1,i+side) for i in range(side*(side-1)) if i%side != side-1]
    border = list(range(side))
    border += [row*side+side-1 for row in range(1,side)]
    border += [(side-1)*side+c for c in range(side-2,-1,-1)]
    border += [r*side for r in range(side-2,0,-1)]
    foot = len(points)
    for index in border:
        x,y,_ = points[index]
        points.append((x,y,-.94))
    for i,index in enumerate(border):
        after = (i+1)%len(border)
        faces.append((border[after],index,foot+i,foot+after))
    faces.append(tuple(reversed(range(foot,foot+len(border)))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj['terrain_attribution'] = ATTRIBUTION
    obj['design_note'] = 'GLO-30 山形加实拍参考雕塑，近景窄脊与岩纹为美术重建'
    return obj


def matte(name,gray):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (gray,gray,gray,1)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = .81
    return mat


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene['terrain_attribution'] = ATTRIBUTION

# 网页版保留可复现的地形工程。只导出山体，灯光和主视觉由舞台负责。
chalk = matte('天都峰 · 舞台花岗岩',.59)
web_model = make_model('黄山天都峰 · 舞台细化版',401,chalk)
bpy.ops.object.select_all(action='DESELECT')
web_model.select_set(True)
bpy.context.view_layer.objects.active = web_model
output = ROOT.parents[2]/'public'/'race-engine'/'variants'/'models'/'tiandu-stage.glb'
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,export_extras=True)
