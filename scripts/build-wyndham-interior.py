"""从已备份的酒店底图生成固定装修候选；不连接服务器、不改写输入。

平面尺寸与开口沿用输入，照片无法量测的吊灯、拱架和饰面比例为估算。
输出沿用编辑器的有界原生网格，不含外部纹理、脚本或收费渲染调用。
"""
import argparse
import copy
import json
import math
import random
import uuid
from collections import Counter
from pathlib import Path


class Mesh:
    """先用米制 Z 向上建模，导出时转为编辑器 Y 向上并修正三角面手性。"""
    def __init__(self):
        self.v, self.f = [], []

    def face(self, points):
        n = len(self.v)
        self.v.extend(points)
        self.f.extend((n, n + i, n + i + 1) for i in range(1, len(points) - 1))

    def box(self, x, y, z, w, d, h):
        p = [(x + a*w/2, y + b*d/2, z + c*h/2) for a,b,c in
             [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            self.face([p[i] for i in face])

    def rect(self, x, y, w, d, z):
        self.face([(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y+d/2,z),(x-w/2,y+d/2,z)])

    def ring(self, x, y, z, radius, tube, segments=32, sides=4):
        # 顶灯使用低面数封闭环，细节留给几何轮廓而非大量重复灯泡网格。
        for i in range(segments):
            a,b = i*math.tau/segments,(i+1)*math.tau/segments
            for j in range(sides):
                c,d = j*math.tau/sides,(j+1)*math.tau/sides
                self.face([(x+(radius+tube*math.cos(q))*math.cos(t),y+(radius+tube*math.cos(q))*math.sin(t),z+tube*math.sin(q))
                           for t,q in [(a,c),(b,c),(b,d),(a,d)]])

    def disk(self, x, y, z, radius, segments=40):
        self.face([(x+radius*math.cos(i*math.tau/segments),y+radius*math.sin(i*math.tau/segments),z) for i in reversed(range(segments))])

    def object(self, label, color, finish, overhead=False):
        minimum=[min(p[i] for p in self.v) for i in range(3)]
        maximum=[max(p[i] for p in self.v) for i in range(3)]
        span=[max(.02,maximum[i]-minimum[i]) for i in range(3)]
        center=[(maximum[i]+minimum[i])/2 for i in range(3)]
        vertices=[]
        for p in self.v:
            vertices.extend([round((p[0]-center[0])/span[0],5),round((p[2]-minimum[2])/span[2],5),round((p[1]-center[1])/span[1],5)])
        # 相同坐标合并，降低 JSON 大小和浏览器上传、恢复成本。
        unique,remap,index=[],{},[]
        for i in range(0,len(vertices),3):
            key=tuple(vertices[i:i+3])
            if key not in remap:
                remap[key]=len(unique)//3
                unique.extend(key)
            index.append(remap[key])
        model={'vertices':unique,'indices':[index[i] for f in self.f for i in (f[0],f[2],f[1])],
               'finish':finish,'decorative':True,'overhead':overhead}
        return dict(id='wy_'+uuid.uuid5(uuid.NAMESPACE_URL,'wy-interior-v1/'+label).hex,type='CUSTOM',label=label,
                    definitionName='温德姆固定装修 · 照片比例估算',x=round(center[0],5),y=round(center[1],5),
                    width=round(span[0],5),length=round(span[1],5),height=round(span[2],5),bottom=round(minimum[2],5),
                    rotation=0,locked=True,role='structure',groupId='wy_fixed_interior',seats=0,color=color,model=model)


def build(source):
    assert not any(o['id'].startswith('wy_') for o in source['objects']),'请使用装修前原始快照，不能重复叠加装修'
    doc=copy.deepcopy(source)
    # 用户明确只保留固定装修；固定 LED 的锁定状态用于区别活动临时屏幕。
    removed=[o for o in doc['objects'] if not o['locked'] or o['type'] in ('TABLE','ROUND_TABLE','CHAIR','NAMEPLATE')]
    doc['objects']=[o for o in doc['objects'] if o not in removed]
    doc['room']['appearance']={'floor':'#c9c2b4','wall':'#e7dfd0','light':'warm','exterior':'daylight'}
    for o in doc['objects']:
        if o['type']=='OBSTACLE' or '门框' in o['label']:
            o['color']='#242b28'
            if o.get('model'):o['model']['finish']='stone'
        elif o['type']=='WINDOW':
            o.update(height=6.4,bottom=.65,color='#d0c6ac')
        elif '窗带' in o['label'] and o.get('model'):
            # 原有上墙从3.2m落到7.05m，保留原编号、柱线和外窗平面位置。
            m=o['model'];low=3.2/8.9
            m['vertices']=[round((7.05+(v*8.9-3.2)*(8.9-7.05)/(8.9-3.2))/8.9,6) if i%3==1 and v>=low-1e-8 else v for i,v in enumerate(m['vertices'])]
            o['color']='#e8dfce'
        elif o['type']=='SCREEN':o['bottom']=1.05
    def add(mesh,label,color,finish='plaster',overhead=False):
        if mesh.v:doc['objects'].append(mesh.object(label,color,finish,overhead))
    # 宴会厅地毯为地面饰面，不作为吸附或碰撞物；金线比例参考现场照片。
    floor=Mesh();floor.rect(24.65,15.75,48.98,22.66,.012);add(floor,'宴会厅蓝灰地毯底色','#87939a','carpet')
    rng=random.Random(20261115)
    for color in ['#74848e','#a1a9ac','#b6b5ae']:
        m=Mesh()
        for i in range(80):
            x=rng.uniform(.4,48.7);y=rng.uniform(4.65,26.8)
            m.rect(x,y,min(rng.uniform(.2,1.6),2*min(x-.15,49.15-x)),.025,.016)
        add(m,'地毯纱线层'+color,color,'carpet')
    m=Mesh()
    for x in [i*1.6+.5 for i in range(30)]:
        for y in [i*1.4+4.8 for i in range(16)]:
            # 交错断开的矩形金线，避免把地毯变成整齐瓷砖网格。
            m.rect(x+.48,y,.96,.016,.02);m.rect(x,y+.36,.016,.72,.02)
    add(m,'地毯金色交错线','#b7a17c','carpet')
    m=Mesh();m.rect(24.65,30.55,48.98,6.8,.012);add(m,'前厅浅色石材地面','#e5dfd1','stone')
    for part in range(2):
        m=Mesh()
        for col in range(part*20,(part+1)*20):
            for row in range(5):
                x=.64+col*1.21;y=27.7+row*1.35
                for inset in [0,.19,.38]:
                    w,d=1.1-inset,1.22-inset
                    m.rect(x,y-d/2,w,.055,.024);m.rect(x-w/2,y,.055,d,.024)
                    m.rect(x,y+d/2,w,.055,.024);m.rect(x+w/2,y,.055,d,.024)
        add(m,'前厅黑白回纹拼花'+str(part+1),'#30332f','stone')
    # 固定墙面：门洞沿用原模型，饰面只铺在实墙；上部百褶浅色面板不封堵开口。
    brown=Mesh();brass=Mesh();white=Mesh();stone=Mesh();veins=Mesh()
    for wall in doc['room']['geometry']['walls']:
        a,b=wall['start'],wall['end']
        if abs(a['y']-b['y'])<.001 and a['y'] in (3.4,4.4,27.1):
            lo,hi=sorted([a['x'],b['x']]);y=a['y'];w=hi-lo
            if w>.2:
                brown.box((lo+hi)/2,y,4.2,w,.25,8.25)
                for i in range(int(w/.85)):
                    brass.box(lo+(i+.5)*.85,y+(.145 if y!=27.1 else -.145),5.6,.022,.025,5.1)
    for x in [4.325,12.2,20.6,29,37.1,45.05]:
        stone.box(x-1.85,27.1,4.25,.28,.32,8.5);stone.box(x+1.85,27.1,4.25,.28,.32,8.5)
        stone.box(x,27.1,7.65,3.9,.32,.25)
        for i in range(30):white.box(x-1.62+i*.112,26.905,5.4,.063,.08,4.2)
        brass.box(x,26.85,3.22,3.45,.03,.065);brass.box(x,27.29,7.75,3.5,.04,.055)
    # 两侧墙面的宽幅暖棕面板与石材基座；LED区域保持无遮挡。
    for x in [.13,49.13]:
        brown.box(x,15.55,.46,.25,22.1,.85)
        for y in [5.1,11.9,17.4,24.9]:
            brown.box(x,y,5,.25,1.6,7.7)
            brass.box(x+(.14 if x<1 else -.14),y,5,.025,.025,7.6)
    # 正面柱和外窗柱以深石材保留体量，几何纹理以独立饰面表示。
    for o in doc['objects'][:]:
        if o['type']!='OBSTACLE' or o['width']<.5:continue
        x,y=o['x'],o['y'];w,d=o['width'],o['length']
        for side in [-1,1]:
            yy=y+side*(d/2+.006);xx=x-w*.35;zz=.2
            for i in range(20):
                nx=max(x-w*.45,min(x+w*.45,xx+rng.uniform(-.3,.3)));nz=zz+.4
                veins.face([(xx,yy,zz),(nx,yy,nz),(nx+.012,yy,nz),(xx+.012,yy,zz)])
                if i%3==0:veins.face([(xx,yy,zz),(x+w*.4,yy,zz+.2),(x+w*.4,yy,zz+.21),(xx+.01,yy,zz)])
                xx,zz=nx,nz
    add(brown,'暖棕硬包与竖向墙板','#8b7965');add(stone,'黑色石材门套','#26302c','stone')
    add(white,'宴会厅门上百褶装饰板','#dfd6c2');add(brass,'墙面黄铜细线','#aa8651','brass')
    add(veins,'固定柱石材浅纹','#b2b2a0','stone')
    # 拱架跨越前厅净宽，底部不另建承重柱；照片未提供剖面，构件尺寸按净空估算。
    arch=Mesh()
    for x in [.5,8.2,16.2,25,33,41.2,48.8]:
        for i in range(32):
            a,b=i*math.pi/32,(i+1)*math.pi/32
            inner,outer=3.12,3.38;yc=30.55;zc=5.25
            p=[(x+side*.16,yc+r*math.cos(t),zc+r*math.sin(t)) for side,r,t in
               [(-1,inner,a),(-1,inner,b),(-1,outer,b),(-1,outer,a),(1,inner,a),(1,inner,b),(1,outer,b),(1,outer,a)]]
            for f in [(0,1,2,3),(4,7,6,5),(0,4,5,1),(3,2,6,7)]:arch.face([p[j] for j in f])
    add(arch,'前厅连续白色拱架','#e8e1d2')
    # 顶部构件独立分组：鸟瞰隐藏，漫游显示。每列对应一个门窗开间，三厅保持连通。
    centers=[4.325,12.2,20.6,29,37.1,45.05]
    for column,x in enumerate(centers):
        coffer=Mesh();metal=Mesh();shade=Mesh()
        for y in [7.7,15.35,23.05]:
            # 矩形格栅下表面留圆洞，内壁升至高处圆盘，形成凹井而非凸出的圆饼。
            hw,hd=3.9,3.65;radius=2.65
            angles=sorted(set([i*math.tau/40 for i in range(40)]+[math.atan2(dy,dx)%math.tau for dx in [-hw,hw] for dy in [-hd,hd]]))
            for i,a in enumerate(angles):
                b=angles[(i+1)%len(angles)]
                def pt(t,r,z):return (x+r*math.cos(t),y+r*math.sin(t),z)
                def outer(t):return min(hw/max(1e-8,abs(math.cos(t))),hd/max(1e-8,abs(math.sin(t))))
                coffer.face([pt(a,radius,8.43),pt(b,radius,8.43),pt(b,outer(b),8.43),pt(a,outer(a),8.43)])
                coffer.face([pt(a,radius,8.43),pt(a,radius,8.8),pt(b,radius,8.8),pt(b,radius,8.43)])
            coffer.disk(x,y,8.82,2.67)
            for tier,(radius,z,count) in enumerate([(1.34,7.42,20),(.98,7.04,16),(.61,6.69,12)]):
                metal.ring(x,y,z,radius,.035,24,4)
                for i in range(count):
                    a=i*math.tau/count;xx=x+radius*math.cos(a);yy=y+radius*math.sin(a)
                    shade.box(xx,yy,z+.17,.26,.24,.27)
                    if tier==0 and i%4==0:metal.box(xx,yy,(8.48+z+.3)/2,.018,.018,8.48-z-.3)
            metal.box(x,y,7.75,.04,.04,1.65)
        add(coffer,'圆形凹井吊顶'+str(column+1),'#dfd5bf','plaster',True)
        add(metal,'三层环形黄铜吊灯骨架'+str(column+1),'#997543','brass',True)
        add(shade,'三层吊灯暖白灯罩'+str(column+1),'#fff0c9','lamp',True)
    roof=Mesh();roof.rect(24.65,15.7,49,23.2,8.88);roof.rect(24.65,30.55,49,6.8,8.88)
    roof.f=[(a,c,b) for a,b,c in roof.f]
    add(roof,'厅内及前厅顶面','#ede5d7','plaster',True)
    for k,x in enumerate(centers):
        lamp=Mesh();metal=Mesh()
        # 前厅半球形鼓灯沿通道重复，底部留空。
        for j in range(6):
            low,high=j*math.pi/12,(j+1)*math.pi/12
            for i in range(24):
                a,b=i*math.tau/24,(i+1)*math.tau/24
                lamp.face([(x+.7*math.cos(t)*math.cos(q),30.55+.7*math.cos(t)*math.sin(q),7.18+.65*math.sin(t)) for t,q in [(low,a),(low,b),(high,b),(high,a)]])
        # 灯罩表面重复的金属小纹样，近似照片中的镂空装饰节奏。
        for level in range(3):
            t=(level+.5)*math.pi/7
            for i in range(18):
                a=(i+level*.4)*math.tau/18;r=.705*math.cos(t)
                metal.box(x+r*math.cos(a),30.55+r*math.sin(a),7.18+.65*math.sin(t),.025,.025,.07)
        metal.ring(x,30.55,7.18,.71,.025,24);metal.box(x,30.55,8.25,.025,.025,1.2)
        for z,r in [(7.4,.66),(7.65,.48)]:metal.ring(x,30.55,z,r,.014,24)
        add(lamp,'前厅鼓形吊灯灯罩'+str(k+1),'#ffe8be','lamp',True)
        add(metal,'前厅鼓灯金属边'+str(k+1),'#9e7541','brass',True)
    # 壁灯使用细长黄铜吊杆和暖白筒形灯罩，布置在厅门间实墙位置。
    m=Mesh();s=Mesh()
    for x in [8.2,16.2,25,33,41.2]:
        m.box(x,27.4,5.2,.025,.12,3.5);m.box(x,27.56,3.85,.26,.26,.75)
        s.box(x,27.56,3.85,.14,.15,.6)
    add(m,'前厅细杆黄铜壁灯','#a47b44','brass');add(s,'前厅壁灯暖光','#ffe6b3','lamp')
    # 预设两个不经过家具的实景机位，原有机位继续保留。
    cameras=[{'id':'wy_foyer','name':'前厅装修','camera':dict(x=3,y=30.55,targetX=45,targetY=30.55,eyeHeight=1.6)},
             {'id':'wy_ballroom','name':'宴会厅装修','camera':dict(x=4,y=24.5,targetX=40,targetY=9,eyeHeight=1.6)}]
    doc['cameras']=[c for c in doc.get('cameras',[]) if c['id'] not in {v['id'] for v in cameras}]+cameras
    return doc,removed


def validate(doc):
    """发布前的本地几何门禁；服务端还会独立校验版本、权限与模型大小。"""
    assert len(json.dumps(doc,ensure_ascii=False,separators=(',',':')))<=2_000_000,'场地文档超过2MB限制'
    assert len(doc['objects'])<=2000
    assert len({o['id'] for o in doc['objects']})==len(doc['objects']),'物品编号重复'
    assert not any(o['type'] in ('TABLE','ROUND_TABLE','CHAIR','NAMEPLATE','STAGE','BACKDROP') for o in doc['objects'])
    assert len([o for o in doc['objects'] if o['type']=='SCREEN'])==4
    for o in doc['objects']:
        a=math.radians(o['rotation']);hx=(abs(math.cos(a))*o['width']+abs(math.sin(a))*o['length'])/2;hy=(abs(math.sin(a))*o['width']+abs(math.cos(a))*o['length'])/2
        assert o['x']-hx>=-.001 and o['x']+hx<=doc['room']['width']+.001,o['label']
        assert o['y']-hy>=-.001 and o['y']+hy<=doc['room']['length']+.001,o['label']
        assert o.get('bottom',0)+o['height']<=doc['room']['height']+.000001,o['label']
        if 'model' not in o:continue
        m=o['model'];assert 12<=len(m['vertices'])<=90000 and 3<=len(m['indices'])<=60000,o['label']
        assert all(0<=v<=1 if i%3==1 else -.5<=v<=.5 for i,v in enumerate(m['vertices'])),o['label']
        assert all(0<=i<len(m['vertices'])/3 for i in m['indices']),o['label']


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();source=json.loads(args.snapshot.read_text(encoding='utf-8'))
    if isinstance(source,list):source=source[0]['document']
    result,removed=build(source);validate(result)
    args.output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(dict(objects=len(result['objects']),removed=dict(Counter(o['type'] for o in removed)),bytes=args.output.stat().st_size),ensure_ascii=False))
