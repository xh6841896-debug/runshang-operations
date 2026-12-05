"""把当前VenueDocument生成Cycles室内效果图；饰面和灯光为方案设定，绝不读取华庭厅库存几何或图片。"""
import argparse
import base64
import json
import math
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from contract import digest, inside, validate, wall_sections


def material(name, color, roughness=.7, grain=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color,1)
    shader.inputs["Roughness"].default_value = roughness
    if grain:
        noise = mat.node_tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = grain
        bump = mat.node_tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .18
        bump.inputs["Distance"].default_value = .004
        mat.node_tree.links.new(noise.outputs["Fac"],bump.inputs["Height"])
        mat.node_tree.links.new(bump.outputs["Normal"],shader.inputs["Normal"])
    return mat


def mesh(name, vertices, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.update()
    obj = bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    data.materials.append(mat)
    return obj


def box(name, position, size, mat, angle=0, bevel=0):
    x,y,z = (v/2 for v in size)
    obj = mesh(name,[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)],
               [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
    obj.location = position
    obj.rotation_euler.z = angle
    if bevel:
        modifier = obj.modifiers.new("边缘倒角","BEVEL")
        modifier.width = min(bevel,min(size)/4)
        modifier.segments = 3
        obj.modifiers.new("加权法线","WEIGHTED_NORMAL")
    return obj


def cloth(width, depth, height, round_table, mat):
    """按真实桌面尺寸生成带褶皱的下垂台布，不用实心盒子代替布料。"""
    count = 96
    vertices = [(0,0,height+.012)]
    profiles = [(1,height+.012),(1.025,height-.025),(1.04,height*.7),(1.04,.06)]
    for row,(scale,z) in enumerate(profiles):
        for i in range(count):
            a = math.tau*i/count
            c,s = math.cos(a),math.sin(a)
            multiplier = 1 if round_table else 1/max(abs(c),abs(s))
            fold = .016*math.sin(24*a)*row/3
            vertices.append((c*(width/2*scale+fold)*multiplier,s*(depth/2*scale+fold)*multiplier,z+.008*math.sin(24*a)*row/3))
    faces = [(0,1+i,1+(i+1)%count) for i in range(count)]
    for row in range(1,len(profiles)):
        for i in range(count):
            a,b = 1+(row-1)*count+i,1+(row-1)*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    obj = mesh("桌布（方案面料）",vertices,faces,mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.modifiers.new("台布厚度","SOLIDIFY").thickness = .002
    return obj


def screen_arc(item, span=1):
    """使用与编辑器相同的弦宽、圆弧和前后方向，正弧度的两端朝向局部 -Y。"""
    half = math.radians(abs(item["screenCurve"]))/2
    radius = item["width"]/(2*math.sin(half))
    mid = item["width"]/4*math.tan(half/2)
    sign = math.copysign(1,item["screenCurve"])
    angles = [(i/12-1)*half*span for i in range(25)]
    return [(radius*math.sin(angle),sign*(mid-2*radius*math.sin(angle/2)**2)) for angle in angles]


def curved_screen_body(item, mat):
    """将屏幕占地沿层高挤出，厚度和贴图使用同一条圆弧。"""
    arc, half_depth, height = screen_arc(item), item["length"]/2, item["height"]
    outline = [(x,y-half_depth) for x,y in arc]+[(x,y+half_depth) for x,y in reversed(arc)]
    length = len(outline)
    points = [(x,y,z) for z in (0,height) for x,y in outline]
    faces = [tuple(reversed(range(length))),tuple(range(length,2*length))]
    for index in range(length):
        other = (index+1)%length
        faces.append((index,other,other+length,index+length))
    return mesh("弧形屏体",points,faces,mat)


def curved_screen_face(item, span, height, gap, mat):
    """画面覆盖圆弧的一段，UV 沿弧长均匀分布，保留完整显示和铺满裁剪。"""
    center = item["height"]/2
    arc = screen_arc(item,span)
    vertices = [(x,y-item["length"]/2-gap,center+z) for x,y in arc for z in (-height/2,height/2)]
    faces = [(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(arc)-1)]
    face = mesh("弧形屏幕正面",vertices,faces,mat)
    # 灯光掠过曲面时连续过渡，避免随圆弧采样出现一条条亮纹。
    for polygon in face.data.polygons:
        polygon.use_smooth = True
    return face


def furniture(item, mats):
    """物品局部坐标整体旋转后放到平面图位置，始终使用同一套真实长宽高。"""
    before = set(bpy.context.scene.objects)
    kind,w,d,h = item["type"],item["width"],item["length"],item["height"]
    color = tuple(int(item["color"][i:i+2],16)/255 for i in (1,3,5))
    chosen = material("物品颜色",color,.65)
    if kind == "SCREEN" and item.get("screenCurve"):
        curved_screen_body(item,mats["dark"])
        if "visual" not in item:
            curved_screen_face(item,.98,h*.97,.01,mats["screen"])
    elif "model" in item:
        values,indices = item["model"]["vertices"],item["model"]["indices"]
        mesh("自定义数值几何",[(values[i]*w,values[i+2]*d,values[i+1]*h) for i in range(0,len(values),3)],
             [indices[i:i+3] for i in range(0,len(indices),3)],chosen)
    elif kind in {"TABLE","ROUND_TABLE","COFFEE_TABLE","CHECKIN"}:
        round_table = kind == "ROUND_TABLE" or item["shape"] == "cylinder"
        if round_table:
            bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.5,depth=.07,location=(0,0,h-.035))
            top=bpy.context.object;top.scale=(w,d,1);top.data.materials.append(mats["wood"])
        else:
            box("桌面",(0,0,h-.035),(w,d,.07),mats["wood"],bevel=.03)
        for x in (-w*.32,w*.32):
            for y in (-d*.32,d*.32):
                box("桌脚",(x,y,h/2),(.04,.04,h),mats["wood"],bevel=.008)
        if kind in {"TABLE","ROUND_TABLE","CHECKIN"}:
            # 与编辑器一致：默认宴会桌为暖白桌布；用户自选面料色必须随当前文档进入效果图。
            cloth_mat = mats["cloth"] if item["color"].lower() == "#b8a48a" else material("定制桌布面料",color,.85,160)
            if kind == "CHECKIN" and item["color"].lower() == "#c39169":
                cloth_mat=material("默认签到台面料",(.14,.22,.32),.85,160)
            cloth(w,d,h,round_table,cloth_mat)
    elif kind == "CHAIR":
        box("软包座面",(0,0,h*.53),(w,d*.9,h*.09),chosen,bevel=.035)
        box("软包靠背",(0,-d*.4,h*.82),(w*.95,d*.12,h*.36),chosen,bevel=.035)
        for x in (-w*.38,w*.38):
            for y in (-d*.33,d*.33):
                box("椅脚",(x,y,h*.25),(.025,.025,h*.5),mats["wood"],bevel=.005)
    elif item["shape"] in {"cylinder","ellipsoid"}:
        if item["shape"] == "cylinder":
            bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.5,depth=1,location=(0,0,h/2))
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.5,location=(0,0,h/2))
        obj = bpy.context.object
        obj.scale = (w,d,h)
        obj.data.materials.append(chosen)
    elif kind in {"DOOR","WINDOW"} and "opening" in item:
        box("门窗左框",(-w/2+.03,0,h/2),(.06,d,h),chosen);box("门窗右框",(w/2-.03,0,h/2),(.06,d,h),chosen);box("门窗上框",(0,0,h-.03),(w,d,.06),chosen)
        opening=item["opening"]
        if kind=="WINDOW":box("窗台",(0,0,.03),(w,d,.06),chosen)
        if opening["kind"]!="open":
            double=opening["kind"]=="double";width=(w-.12)/(2 if double else 1)
            for i in range(2 if double else 1):
                side=1 if i==0 else -1;hinge=-w/2+.06 if i==0 else w/2-.06;angle=side*math.radians(opening["angle"])
                position=(hinge+side*width/2*math.cos(angle),side*width/2*math.sin(angle),h/2)
                box("玻璃窗" if kind=="WINDOW" else "门扇",position,(width,.045,h-.12),mats["glass"] if kind=="WINDOW" or opening["kind"]=="glass" else mats["wood"],angle,.008)
    elif kind in {"BACKDROP","TRUSS"}:
        for x in (-w/2+.18,w/2-.18):
            box("桁架立柱",(x,0,h/2),(.16,.16,h),mats["metal"],bevel=.008);box("支架底座",(x,0,.03),(.36,d,.06),mats["metal"])
            for i in range(max(0,math.floor((h-.3)/.5))):box("桁架腹杆",(x,0,.3+i*.5),(.04,.1,.4),mats["metal"],bevel=.005)
        box("桁架横梁",(0,0,h-.08),(w,.16,.16),mats["metal"],bevel=.008)
        if kind=="BACKDROP":box("签到灯布",(0,-d/2+.03,h/2),(w-.3,.025,h-.25),chosen)
    elif kind not in {"DOOR","EXIT"}:
        # 出入口只是位置标识，不用实心家具堵住原墙段中保留的门洞。
        box("场地物品",(0,0,h/2),(w,d,h),mats["dark"] if kind in {"STAGE","SCREEN","SPEAKER"} else chosen,bevel=.02)
        if kind == "SCREEN":
            box("屏幕示意面",(0,-d/2-.005,h/2),(w*.98,.01,h*.97),mats["screen"])
    if "visual" in item:
        visual_surface(item)
    angle = math.radians(item["rotation"])
    for obj in set(bpy.context.scene.objects)-before:
        x,y,z = obj.location
        obj.location = (item["x"]+math.cos(angle)*x-math.sin(angle)*y,item["y"]+math.sin(angle)*x+math.cos(angle)*y,z+item.get("bottom",0))
        obj.rotation_euler.z += angle


def visual_surface(item):
    """图片从已鉴权的场景字节解码，不访问网络；灯布参与照明，屏幕可自行发光。"""
    visual=item["visual"];screen=item["type"]=="SCREEN"
    with TemporaryDirectory(prefix="venue-visual-") as directory:
        path=Path(directory)/("visual.png" if visual["mime"]=="image/png" else "visual.jpg")
        path.write_bytes(base64.b64decode(visual["image"],validate=True));image=bpy.data.images.load(str(path),check_existing=False);image.pack()
    curved = screen and item.get("screenCurve")
    width,height=(item["width"]*.98,item["height"]*.97) if screen else (item["width"]-.3,item["height"]-.25)
    if curved:
        half = math.radians(abs(curved))/2
        width *= half/math.sin(half)
    ratio=image.size[0]/image.size[1];target=width/height;u=v=1;span=.98
    if visual["fit"]=="contain":
        width_scale=min(1,ratio/target)
        width*=width_scale;height*=min(1,target/ratio);span*=width_scale
    else:u=min(1,target/ratio);v=min(1,ratio/target)
    mat=material("屏幕主视觉" if screen else "印刷主视觉",(1,1,1),.3 if screen else .95)
    texture=mat.node_tree.nodes.new("ShaderNodeTexImage");texture.image=image;shader=mat.node_tree.nodes.get("Principled BSDF")
    mat.node_tree.links.new(texture.outputs["Color"],shader.inputs["Base Color"])
    if screen:
        mat.node_tree.links.new(texture.outputs["Color"],shader.inputs["Emission Color"]);shader.inputs["Emission Strength"].default_value=visual["brightness"]
    # 屏幕示意面的最前沿在-.01米，主视觉必须更靠前，避免云端被示意面遮住而预览正常。
    y=-item["length"]/2-(.016 if screen else .008);center=item["height"]/2
    if curved:
        obj = curved_screen_face(item,span,height,.016,mat)
        uv = obj.data.uv_layers.new(name="UVMap")
        last = len(obj.data.vertices)//2-1
        for loop in obj.data.loops:
            index = loop.vertex_index
            uv.data[loop.index].uv = ((1-u)/2+u*(index//2)/last,(1-v)/2+v*(index%2))
    else:
        obj=mesh("主视觉正面",[(-width/2,y,center-height/2),(width/2,y,center-height/2),(width/2,y,center+height/2),(-width/2,y,center+height/2)],[(0,1,2,3)],mat)
        uv=obj.data.uv_layers.new(name="UVMap")
        for loop,coordinate in zip(uv.data,[((1-u)/2,(1-v)/2),((1+u)/2,(1-v)/2),((1+u)/2,(1+v)/2),((1-u)/2,(1+v)/2)]):loop.uv=coordinate


def render(scene_data, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    room,objects = scene_data["document"]["room"],scene_data["document"]["objects"]
    outline,walls,height = room["geometry"]["outline"],room["geometry"]["walls"],room["height"]
    appearance=room.get("appearance",{})
    def color(value):
        # UI颜色是sRGB；Cycles材质输入使用线性RGB，避免相同色号在预览与成图中明显偏亮。
        values=[int(value[i:i+2],16)/255 for i in (1,3,5)]
        return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values)
    mats = {"wall":material("米灰墙面（方案设定）",color(appearance.get("wall","#e6dfd2")),.8,30),"ceiling":material("暖白顶棚（方案设定）",(.75,.72,.65)),
            "floor":material("地毯（方案设定）",color(appearance.get("floor","#b6a999")),.95,120),"wood":material("木饰面（方案设定）",(.12,.065,.03),.4,25),
            "cloth":material("暖白桌布（方案设定）",(.78,.74,.65),.85,160),"dark":material("设备深色面",(.025,.03,.04)),
            "screen":material("屏幕示意",(.18,.28,.34)),"metal":material("支架金属",(.5,.55,.6),.28),"glass":material("门窗玻璃",(.75,.88,.94),.12)}
    glass=mats["glass"].node_tree.nodes.get("Principled BSDF");glass.inputs["Transmission Weight"].default_value=.92;glass.inputs["IOR"].default_value=1.45
    # 中性酒店仅为方案装修：统一墙裙、金属收边与吊顶灯盘，不能称为酒店实景复刻。
    trim=material("香槟金收边（示意装修）",(.32,.25,.16),.32)
    trim.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.65
    luminous=material("灯盘柔光罩",(.85,.8,.7),.4)
    bulb=luminous.node_tree.nodes.get("Principled BSDF");bulb.inputs["Emission Color"].default_value=(1,.86,.68,1);bulb.inputs["Emission Strength"].default_value=2
    # Blender 4.4返回原顶点索引，凹多边形按真实边界三角化，不能用外接矩形填地面。
    polygon = [Vector((p["x"],p["y"],0)) for p in outline]
    faces = tessellate_polygon([polygon])
    triangles = [[polygon[index] for index in face] for face in faces]
    vertices = [(v.x,v.y,0) for v in polygon]
    mesh("实际轮廓地面",vertices,faces,mats["floor"])
    mesh("完整层高顶棚",[(x,y,height) for x,y,z in vertices],[tuple(reversed(f)) for f in faces],mats["ceiling"])
    for wall in walls:
        a,b = wall["start"],wall["end"]
        for section in wall_sections(wall,objects,height):
            x,y,w,bottom,h,angle=(section[k] for k in ("x","y","width","bottom","height","angle"))
            box("实际墙段",(x,y,bottom+h/2),(w,wall["thickness"],h),mats["wall"],angle,.008)
            skirt=min(h,max(0,.7-bottom))
            if skirt>0:box("木质墙裙（方案设定）",(x,y,bottom+skirt/2),(w,wall["thickness"]+.03,skirt),mats["wood"],angle,.008)
            if bottom<.7<bottom+h:
                box("墙裙金属压条",(x,y,.71),(w,wall["thickness"]+.045,.025),trim,angle,.006)
            if bottom<height-.55<bottom+h:
                box("顶墙阴角线",(x,y,height-.55),(w,wall["thickness"]+.07,.045),mats["ceiling"],angle,.008)
    # 未实测的室外使用中性地面和环境光，不伪造酒店外景，也不让门窗外落入黑色虚空。
    box("中性室外地面",(room["width"]/2,room["length"]/2,-.12),(1000,1000,.1),material("室外中性地面",(.35,.39,.44),.9))
    for item in objects:
        furniture(item,mats)
    minimum_x,maximum_x = min(p["x"] for p in outline),max(p["x"] for p in outline)
    minimum_y,maximum_y = min(p["y"] for p in outline),max(p["y"] for p in outline)
    nx,ny = min(8,max(2,math.ceil((maximum_x-minimum_x)/5))),min(8,max(2,math.ceil((maximum_y-minimum_y)/5)))
    for ix in range(nx):
        for iy in range(ny):
            x,y = minimum_x+(ix+.5)*(maximum_x-minimum_x)/nx,minimum_y+(iy+.5)*(maximum_y-minimum_y)/ny
            if not inside((x,y),outline):
                continue
            # 灯盘与面光分离：灯具可见而采样面积较大，避免只有均匀白顶、看不到光源的空模型感。
            box("吊顶灯盘底框（示意）",(x,y,height-.14),(1.6,1.6,.14),trim,bevel=.035)
            box("吊顶柔光罩（示意）",(x,y,height-.225),(1.43,1.43,.035),luminous,bevel=.018)
            lamp = bpy.data.lights.new("室内面光（方案设定）","AREA")
            lamp.energy = 60*(height/3.5)**1.4
            lamp.color = (1,.84,.66) if appearance.get("light","warm")=="warm" else ((.84,.92,1) if appearance.get("light")=="daylight" else (1,1,1))
            lamp.shape = "DISK"
            lamp.size = 2.5
            obj = bpy.data.objects.new(lamp.name,lamp)
            scene.collection.objects.link(obj)
            obj.location = (x,y,height-.26)
    camera = scene_data["camera"]
    if camera is None:
        triangle = max(triangles,key=lambda t:(t[1]-t[0]).cross(t[2]-t[0]).length)
        center = sum(triangle,Vector())/3
        position = triangle[0]*.65+center*.35
        camera = {"x":position.x,"y":position.y,"targetX":center.x,"targetY":center.y,"eyeHeight":min(1.6,height-.1)}
    bpy.ops.object.camera_add(location=(camera["x"],camera["y"],camera["eyeHeight"]))
    view = bpy.context.object
    target = Vector((camera["targetX"],camera["targetY"],camera["eyeHeight"]+.25))
    view.rotation_euler = (target-view.location).to_track_quat("-Z","Y").to_euler()
    view.data.lens = 20
    view.data.clip_end = 1000
    scene.camera = view
    scene.render.engine = "CYCLES"
    device = "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX","CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            for candidate in prefs.devices:
                candidate.use = candidate.type == backend
            if any(candidate.use for candidate in prefs.devices):
                scene.cycles.device = "GPU"
                device = backend
                break
        except (TypeError,RuntimeError):
            continue
    if device == "CPU" and os.environ.get("RENDER_REQUIRE_GPU","1") == "1":
        raise RuntimeError("GPU not available; refusing paid CPU fallback")
    draft = os.environ.get("RENDER_DRAFT") == "1"
    scene.cycles.samples = 8 if draft else 64
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .035
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.render.resolution_x,scene.render.resolution_y = (640,360) if draft else (1920,1080)
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("环境光")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.55,.67,.85,1) if appearance.get("exterior")=="daylight" else (.6,.63,.68,1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .55
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
    metadata = {"device":device,"blender":bpy.app.version_string,"decoration":"neutral-hotel-v1","sceneHash":digest(scene_data),"height":height,"walls":len(walls),"objects":len(objects),"camera":camera,"resolution":[scene.render.resolution_x,scene.render.resolution_y]}
    # 元数据追加后缀，避免输入scene.json与输出scene.png同名时覆盖原始场地快照。
    output.with_name(output.name+".json").write_text(json.dumps(metadata),encoding="utf-8")
    print(json.dumps(metadata),flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--scene",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:])
    render(validate(json.loads(args.scene.read_text(encoding="utf-8-sig"))),args.output)
