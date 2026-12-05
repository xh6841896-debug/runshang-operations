"""云端只接受有界米制数据和已授权图片字节，拒绝脚本、路径、外部URL和未经校准的场地。"""
import base64
import hashlib
import json
import math
import struct

# 单次渲染的物品上限与应用端一致，桌签由应用端在提交快照中排除。
MAX_RENDER_OBJECTS = 600
TYPES = {"TABLE", "ROUND_TABLE", "CHAIR", "STAGE", "LECTERN", "SCREEN", "BOOTH", "CHECKIN", "NAMEPLATE", "OBSTACLE", "DOOR", "EXIT", "SOFA", "COFFEE_TABLE", "SPEAKER", "CUSTOM", "WINDOW", "BACKDROP", "TRUSS"}


def number(value, low, high):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError("尺寸、坐标或数量超出渲染范围")
    return value


def point(raw, width, length):
    return {"x": number(raw["x"], 0, width), "y": number(raw["y"], 0, length)}


def inside(p, outline):
    """按真实凹多边形检查镜头和取景目标，不能用外接矩形代替可用地面。"""
    x, y = p
    result = False
    for a, b in zip(outline, outline[1:]+outline[:1]):
        if (a["y"] > y) != (b["y"] > y) and x < (b["x"]-a["x"])*(y-a["y"])/(b["y"]-a["y"])+a["x"]:
            result = not result
    return result


def image_dimensions(data,mime):
    """解码前读取PNG/JPEG尺寸，限制像素数，防止小文件触发巨量纹理内存分配。"""
    if mime=="image/png" and len(data)>=24 and data[12:16]==b"IHDR":
        width,height=struct.unpack(">II",data[16:24])
    else:
        index=2;width=height=0
        while index+4<=len(data):
            if data[index]!=255:break
            marker=data[index+1];index+=2
            if marker in {0xD8,0xD9}:continue
            size=int.from_bytes(data[index:index+2],"big")
            if size<2 or index+size>len(data):break
            if marker in {0xC0,0xC1,0xC2} and size>=7:
                height,width=struct.unpack(">HH",data[index+3:index+7]);break
            index+=size
    if not width or not height or width*height>20_000_000:raise ValueError("主视觉图片尺寸无效或超过2000万像素")
    return width,height


def wall_sections(wall,objects,height):
    """门窗从关联墙段中留洞，同时保留窗下墙与门窗上方墙体；不改写保存的原墙线。"""
    a,b=wall["start"],wall["end"];span=math.hypot(b["x"]-a["x"],b["y"]-a["y"]);angle=math.atan2(b["y"]-a["y"],b["x"]-a["x"])
    openings=[]
    for item in objects:
        if "opening" not in item or "model" in item:continue
        dx,dy=item["x"]-a["x"],item["y"]-a["y"]
        center=dx*math.cos(angle)+dy*math.sin(angle)
        if not 0<=center<=span or abs(-dx*math.sin(angle)+dy*math.cos(angle))>wall["thickness"]/2+.03 or abs(math.sin(math.radians(item["rotation"])-angle))>=.02:continue
        openings.append((max(0,center-item["width"]/2),min(span,center+item["width"]/2),item.get("bottom",0),item.get("bottom",0)+item["height"]))
    stops=sorted({0,span,*[p for opening in openings for p in opening[:2]]})
    result=[]
    for start,end in zip(stops,stops[1:]):
        center=(start+end)/2;cursor=0;solids=[]
        for left,right,bottom,top in sorted(openings,key=lambda o:o[2]):
            if not left<center<right:continue
            if bottom>cursor:solids.append((cursor,min(bottom,height)))
            cursor=min(height,max(cursor,top))
        if cursor<height:solids.append((cursor,height))
        for bottom,top in solids:
            if top-bottom>.001:result.append({"x":a["x"]+math.cos(angle)*center,"y":a["y"]+math.sin(angle)*center,"width":end-start,"bottom":bottom,"height":top-bottom,"angle":angle})
    return result


def validate(raw):
    doc = raw["document"]
    room = doc["room"]
    if doc.get("schemaVersion") != 1 or room.get("estimated") is not False:
        raise ValueError("请先校准并应用场地底图")
    width, length, height = (number(room[key], 1, limit) for key, limit in (("width", 300), ("length", 300), ("height", 50)))
    source = room["geometry"]
    if not isinstance(source["outline"], list) or not 3 <= len(source["outline"]) <= 120 or not isinstance(source["walls"], list) or len(source["walls"]) > 240:
        raise ValueError("轮廓和墙段数量无效")
    outline = [point(p, width, length) for p in source["outline"]]
    area = abs(sum(a["x"]*b["y"]-b["x"]*a["y"] for a, b in zip(outline, outline[1:]+outline[:1]))) / 2
    if area < .1:
        raise ValueError("地面面积无效")
    # 凹角可保留；自交轮廓必须拒绝，避免渲染时把不确定的地面补成另一块区域。
    def cross(a, b, c):
        return (b["x"]-a["x"])*(c["y"]-a["y"])-(b["y"]-a["y"])*(c["x"]-a["x"])
    edges = list(zip(outline, outline[1:]+outline[:1]))
    for i, (a, b) in enumerate(edges):
        if math.hypot(a["x"]-b["x"], a["y"]-b["y"]) < .05:
            raise ValueError("轮廓边过短")
        for j, (c, d) in enumerate(edges):
            if j <= i+1 or (i == 0 and j == len(edges)-1):
                continue
            if cross(a,b,c)*cross(a,b,d) <= 0 and cross(c,d,a)*cross(c,d,b) <= 0 and max(min(a["x"],b["x"]),min(c["x"],d["x"])) <= min(max(a["x"],b["x"]),max(c["x"],d["x"])) and max(min(a["y"],b["y"]),min(c["y"],d["y"])) <= min(max(a["y"],b["y"]),max(c["y"],d["y"])):
                raise ValueError("轮廓不能自交")
    walls = []
    for wall in source["walls"]:
        start, end = point(wall["start"], width, length), point(wall["end"], width, length)
        if math.hypot(start["x"]-end["x"], start["y"]-end["y"]) < .05:
            raise ValueError("墙段过短")
        walls.append({"start": start, "end": end, "thickness": number(wall["thickness"], .02, 2)})
    if not isinstance(doc["objects"], list) or len(doc["objects"]) > MAX_RENDER_OBJECTS:
        raise ValueError(f"单次云端写实渲染最多支持 {MAX_RENDER_OBJECTS} 件可渲染物品")
    appearance=room.get("appearance")
    if appearance is not None:
        if not isinstance(appearance,dict) or set(appearance)!={"floor","wall","light","exterior"} or appearance["light"] not in {"warm","neutral","daylight"} or appearance["exterior"] not in {"neutral","daylight"}:
            raise ValueError("材质环境设置无效")
        for key in ("floor","wall"):
            value=appearance[key]
            if not isinstance(value,str) or len(value)!=7 or value[0]!="#" or any(c not in "0123456789abcdefABCDEF" for c in value[1:]):
                raise ValueError("材质颜色无效")
    objects = []
    image_bytes=0
    for source in doc["objects"]:
        if source["type"] not in TYPES or source.get("shape", "box") not in {"box", "cylinder", "ellipsoid"}:
            raise ValueError("物品类型无效")
        item = {"type": source["type"], "shape": source.get("shape", "box")}
        for key, low, high in (("x",0,width),("y",0,length),("width",.02,300),("length",.02,300),("height",.01,height),("rotation",-360,360)):
            item[key] = number(source[key], low, high)
        if "model" not in source and item['type'] in {"DOOR","WINDOW","BACKDROP","TRUSS"} and (item['width']<.4 or item['height']<.3):raise ValueError("框架尺寸过小")
        depth = item["length"]
        if "screenCurve" in source:
            if item["type"] != "SCREEN":
                raise ValueError("只有屏幕可以设置弧度")
            curve = item["screenCurve"] = number(source["screenCurve"], -120, 120)
            # 与编辑器使用同一弦宽和拱高，弯曲后仍校验实际占地。
            depth += item["width"]/2*math.tan(math.radians(abs(curve))/4)
        angle = math.radians(item["rotation"])
        half_x = (abs(math.cos(angle))*item["width"]+abs(math.sin(angle))*depth)/2
        half_y = (abs(math.sin(angle))*item["width"]+abs(math.cos(angle))*depth)/2
        if item["x"]-half_x < -.001 or item["x"]+half_x > width+.001 or item["y"]-half_y < -.001 or item["y"]+half_y > length+.001:
            raise ValueError("物品超出画布范围")
        color = source.get("color", "#b8a48a")
        if not isinstance(color, str) or len(color) != 7 or color[0] != "#" or any(c not in "0123456789abcdefABCDEF" for c in color[1:]):
            raise ValueError("颜色无效")
        item["color"] = color
        item["bottom"]=number(source.get("bottom",0),0,height-item["height"])
        if "opening" in source:
            opening=source["opening"]
            if not isinstance(opening,dict) or set(opening)!={"kind","angle"} or (item["type"]=="WINDOW" and opening["kind"]!="window") or (item["type"]=="DOOR" and opening["kind"] not in {"single","double","glass","open"}) or item["type"] not in {"DOOR","WINDOW"}:
                raise ValueError("门窗设置无效")
            item["opening"]={"kind":opening["kind"],"angle":number(opening["angle"],0,110)}
        if "visual" in source:
            visual=source["visual"]
            if item["type"] not in {"SCREEN","BACKDROP"} or not isinstance(visual,dict) or set(visual)!={"image","mime","fit","brightness"} or visual["mime"] not in {"image/png","image/jpeg"} or visual["fit"] not in {"contain","cover"} or not isinstance(visual["image"],str) or len(visual["image"])>1_333_336:
                raise ValueError("主视觉格式无效")
            data=base64.b64decode(visual["image"],validate=True);image_bytes+=len(data)
            if not 1<=len(data)<=1_000_000 or image_bytes>4_000_000 or not (data.startswith(b"\x89PNG\r\n\x1a\n") if visual["mime"]=="image/png" else data.startswith(b"\xff\xd8\xff")):
                raise ValueError("主视觉图片超过限制或内容无效")
            image_dimensions(data,visual["mime"])
            item["visual"]={"image":visual["image"],"mime":visual["mime"],"fit":visual["fit"],"brightness":number(visual["brightness"],0,3)}
        if "model" in source:
            vertices, indices = source["model"]["vertices"], source["model"]["indices"]
            if not isinstance(vertices, list) or not isinstance(indices, list) or not 12 <= len(vertices) <= 90000 or len(vertices)%3 or not 3 <= len(indices) <= 60000 or len(indices)%3:
                raise ValueError("自定义几何超过渲染限制")
            # 沿用编辑器OBJ规范：水平轴以中心归一化，竖直Y轴从地面0到顶部1。
            for index,v in enumerate(vertices):
                number(v, -.001 if index%3 == 1 else -.501, 1.001 if index%3 == 1 else .501)
            if any(type(i) is not int or not 0 <= i < len(vertices)//3 for i in indices):
                raise ValueError("自定义几何索引无效")
            item["model"] = {"vertices": vertices, "indices": indices}
        # 姓名、桌签、名单关联及原始场地图纸不发送；渲染只消费几何、颜色和已授权主视觉字节。
        if item["type"] != "NAMEPLATE":
            objects.append(item)
    camera = raw.get("camera")
    if camera is not None:
        camera = {key: number(camera[key], 0, width if key in {"x","targetX"} else length) for key in ("x","y","targetX","targetY")}
        camera["eyeHeight"] = number(raw["camera"].get("eyeHeight", 1.6), 1.2, min(2, height-.1))
        if not inside((camera["x"],camera["y"]), outline) or not inside((camera["targetX"],camera["targetY"]), outline) or math.hypot(camera["x"]-camera["targetX"],camera["y"]-camera["targetY"]) < .5:
            raise ValueError("镜头和目标须位于场地内且相距至少0.5米")
    safe_room={"width":width,"length":length,"height":height,"estimated":False,"geometry":{"outline":outline,"walls":walls}}
    if appearance is not None:safe_room["appearance"]=appearance
    return {"document": {"schemaVersion": 1, "room":safe_room, "objects":objects}, "camera":camera}


def digest(scene):
    return hashlib.sha256(json.dumps(scene, sort_keys=True, separators=(",",":"), ensure_ascii=False).encode()).hexdigest()
