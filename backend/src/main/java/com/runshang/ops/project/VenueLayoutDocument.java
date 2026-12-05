package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import java.awt.geom.Line2D;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 二维与三维使用同一米制数据；模型只接受有限归一化三角网格，不存脚本或远程资源引用。 */
final class VenueLayoutDocument {
    private VenueLayoutDocument() {}
    static final Set<String> TYPES=Set.of("TABLE","ROUND_TABLE","CHAIR","STAGE","LECTERN","SCREEN","BOOTH","CHECKIN","NAMEPLATE","OBSTACLE","DOOR","EXIT","SOFA","COFFEE_TABLE","SPEAKER","CUSTOM","WINDOW","BACKDROP","TRUSS");
    static JsonNode defaults(ObjectMapper mapper,String name) {
        var doc=mapper.createObjectNode(); doc.put("schemaVersion",1); doc.put("name",name);
        var room=doc.putObject("room"); room.put("width",12); room.put("length",18); room.put("height",3.5); room.put("estimated",true); room.put("grid",0.1);
        doc.putArray("objects"); return doc;
    }
    static JsonNode validate(JsonNode doc) {
        if(doc==null || !doc.isObject() || doc.toString().length()>2_000_000 || doc.path("schemaVersion").asInt()!=1) fail("场地文档格式无效");
        text(doc,"name",160,false); var room=doc.path("room"); if(!room.isObject() || !room.path("estimated").isBoolean()) fail("请设置场地尺寸和尺寸来源");
        number(room,"width",1,300); number(room,"length",1,300); number(room,"height",1,50); number(room,"grid",0.01,1);
        // 参考图偏移仅为有限米制坐标，不接受外部图片地址；扩建和撤销沿用同一文档原点。
        if(room.has("planOffset")) {
            var offset=room.path("planOffset");if(!offset.isObject()||offset.size()!=2)fail("参考图位置无效");
            number(offset,"x",-300,300);number(offset,"y",-300,300);
        }
        if(room.has("planScale"))number(room,"planScale",.000001,1000);
        if(room.has("geometry")) geometry(room);
        if(room.has("appearance")) {
            var appearance=room.path("appearance");
            if(!appearance.isObject()||appearance.size()!=4||!appearance.path("floor").asText().matches("#[0-9a-fA-F]{6}")||!appearance.path("wall").asText().matches("#[0-9a-fA-F]{6}")||!Set.of("warm","neutral","daylight").contains(appearance.path("light").asText())||!Set.of("neutral","daylight").contains(appearance.path("exterior").asText()))fail("场地材质与环境设置无效");
        }
        if(doc.has("cameras")) {
            if(!doc.path("cameras").isArray()||doc.path("cameras").size()>20)fail("最多保存20个机位");
            var cameraIds=new HashSet<String>();
            for(var view:doc.path("cameras")) {
                text(view,"id",64,false);text(view,"name",60,false);if(!cameraIds.add(view.path("id").asText()))fail("机位编号重复");
                var camera=view.path("camera");for(String key:List.of("x","targetX"))number(camera,key,0,room.path("width").asDouble());for(String key:List.of("y","targetY"))number(camera,key,0,room.path("length").asDouble());number(camera,"eyeHeight",1.2,Math.min(2,room.path("height").asDouble()-.1));
            }
        }
        var objects=doc.path("objects"); if(!objects.isArray() || objects.size()>2000) fail("场地最多容纳2000个物品");
        var ids=new HashSet<String>();
        for(var item:objects) {
            text(item,"id",64,false); if(!item.path("id").asText().matches("[a-zA-Z0-9_-]{1,64}") || !ids.add(item.path("id").asText())) fail("物品编号无效或重复");
            if(!TYPES.contains(item.path("type").asText())) fail("物品类型无效");
            text(item,"label",160,true); text(item,"groupId",64,true);
            if(item.has("definitionName"))text(item,"definitionName",100,false);
            if(item.has("shape") && !Set.of("box","cylinder","ellipsoid").contains(item.path("shape").asText()))fail("物品基本外形无效");
            if(item.has("model"))model(item.path("model"));
            // 图片只可引用已扫描的私有素材ID；发布范围由场地服务另外校验，绝不接受内嵌图片或外部URL。
            if(item.has("role")&&!Set.of("structure","event").contains(item.path("role").asText()))fail("物品归属无效");
            if(item.has("needsReview")&&!item.path("needsReview").isBoolean())fail("尺寸核实标记无效");
            if(item.has("bottom"))number(item,"bottom",0,room.path("height").asDouble());
            if(item.has("visual")) {
                var visual=item.path("visual");if(!Set.of("SCREEN","BACKDROP").contains(item.path("type").asText())||!visual.isObject()||visual.size()!=3||!Set.of("contain","cover").contains(visual.path("fit").asText()))fail("主视觉设置无效");
                try{UUID.fromString(visual.path("assetId").asText());}catch(IllegalArgumentException failure){fail("主视觉编号无效");}
                number(visual,"brightness",0,3);
            }
            if(item.has("opening")) {
                var opening=item.path("opening");String kind=opening.path("kind").asText();
                if(!opening.isObject()||opening.size()!=2||!(item.path("type").asText().equals("WINDOW")?kind.equals("window"):item.path("type").asText().equals("DOOR")&&Set.of("single","double","glass","open").contains(kind)))fail("门窗形式无效");
                number(opening,"angle",0,110);
            }
            for(String key:List.of("tableId","seatId","rosterId"))if(item.has(key)) {
                text(item,key,64,false);
                if(!"NAMEPLATE".equals(item.path("type").asText()))fail("只有桌签可关联桌位、座位或名单");
            }
            if(!item.path("locked").isBoolean() || !item.path("color").asText().matches("#[0-9a-fA-F]{6}")) fail("物品属性无效");
            number(item,"x",0,300); number(item,"y",0,300); number(item,"width",0.02,300); number(item,"length",0.02,300); number(item,"height",0.01,50); number(item,"rotation",-360,360);
            if(!item.has("model")&&Set.of("DOOR","WINDOW","BACKDROP","TRUSS").contains(item.path("type").asText())&&(item.path("width").asDouble()<.4||item.path("height").asDouble()<.3))fail("框架宽度至少0.4米，高度至少0.3米");
            if(!item.path("seats").isIntegralNumber() || item.path("seats").asInt()<0 || item.path("seats").asInt()>100) fail("座位数应为0至100");
            double width=item.path("width").asDouble(),depth=item.path("length").asDouble();
            if(item.has("screenCurve")){
                if(!item.path("type").asText().equals("SCREEN"))fail("只有屏幕可以设置弧度");
                number(item,"screenCurve",-120,120);
                // 增加圆弧拱高，按弯曲后的占地验证越界；宽度仍为屏幕端到端直线距离。
                depth+=width/2*Math.tan(Math.toRadians(Math.abs(item.path("screenCurve").asDouble()))/4);
            }
            double radians=Math.toRadians(item.path("rotation").asDouble());
            double halfX=(Math.abs(Math.cos(radians))*width+Math.abs(Math.sin(radians))*depth)/2;
            double halfY=(Math.abs(Math.sin(radians))*width+Math.abs(Math.cos(radians))*depth)/2;
            double x=item.path("x").asDouble(),y=item.path("y").asDouble();
            if(x-halfX<-.001 || y-halfY<-.001 || x+halfX>room.path("width").asDouble()+.001 || y+halfY>room.path("length").asDouble()+.001) fail("物品“"+item.path("label").asText()+"”超出场地，请调整位置或尺寸");
            if(item.path("height").asDouble()+item.path("bottom").asDouble()>room.path("height").asDouble()) fail("物品高度超过层高");
        }
        for(var item:objects)for(String key:List.of("tableId","seatId"))if(item.has(key)) {
            JsonNode target=null;for(var candidate:objects)if(candidate.path("id").asText().equals(item.path(key).asText()))target=candidate;
            if(target==null || (key.equals("seatId")?!target.path("type").asText().equals("CHAIR"):!Set.of("TABLE","ROUND_TABLE","COFFEE_TABLE","CHECKIN").contains(target.path("type").asText())))fail("桌签关联的桌位或座位不存在");
        }
        return doc.deepCopy();
    }
    /** 方案只接收有界的米制轮廓和墙段，原始图纸、图片地址和脚本不进入模型数据。 */
    private static void geometry(JsonNode room) {
        var geometry=room.path("geometry");
        var outline=geometry.path("outline");
        var walls=geometry.path("walls");
        if(!geometry.isObject() || geometry.size()!=2 || !outline.isArray() || outline.size()<3 || outline.size()>120
                || !walls.isArray() || walls.size()>240) fail("场地轮廓或墙段数量无效");
        double width=room.path("width").asDouble(), length=room.path("length").asDouble();
        var points=new ArrayList<PlanPoint>();
        for(var item:outline) points.add(point(item,width,length));
        double area=0;
        for(int i=0;i<points.size();i++) {
            var a=points.get(i); var b=points.get((i+1)%points.size());
            if(a.distance(b)<.05) fail("场地轮廓的边至少为0.05米");
            area+=a.x*b.y-b.x*a.y;
            for(int j=i+1;j<points.size();j++) {
                var c=points.get(j); var d=points.get((j+1)%points.size());
                boolean overlap;
                if(j==i+1) overlap=onSegment(d,a,b) || onSegment(a,c,d);
                else if(i==0 && j==points.size()-1) overlap=onSegment(c,a,b) || onSegment(b,c,d);
                else overlap=Line2D.linesIntersect(a.x,a.y,b.x,b.y,c.x,c.y,d.x,d.y);
                if(overlap) fail("场地轮廓不能自交或折回");
            }
        }
        if(Math.abs(area)<.02) fail("场地轮廓面积过小");
        for(var wall:walls) {
            if(!wall.isObject() || wall.size()!=3) fail("场地墙段格式无效");
            number(wall,"thickness",.02,2);
            if(point(wall.path("start"),width,length).distance(point(wall.path("end"),width,length))<.05) fail("墙段至少为0.05米");
        }
    }
    private record PlanPoint(double x,double y) {
        double distance(PlanPoint other) { return Math.hypot(x-other.x,y-other.y); }
    }
    private static boolean onSegment(PlanPoint p,PlanPoint a,PlanPoint b) {
        return Line2D.ptSegDist(a.x,a.y,b.x,b.y,p.x,p.y)<1e-8;
    }
    private static PlanPoint point(JsonNode point,double width,double length) {
        if(!point.isObject() || point.size()!=2) fail("场地坐标格式无效");
        number(point,"x",0,width); number(point,"y",0,length);
        return new PlanPoint(point.path("x").asDouble(),point.path("y").asDouble());
    }
    /** 文档长度之外再限制几何规模、坐标和索引，防止模型数据造成越界访问或无限渲染负担。 */
    private static void model(JsonNode model) {
        var vertices=model.path("vertices");var indices=model.path("indices");
        if(!vertices.isArray() || vertices.size()<12 || vertices.size()>90000 || vertices.size()%3!=0 || !indices.isArray() || indices.size()<3 || indices.size()>60000 || indices.size()%3!=0)fail("模型几何数量无效");
        for(int i=0;i<vertices.size();i++){var value=vertices.get(i);double n=value.asDouble();if(!value.isNumber() || !Double.isFinite(n) || (i%3==1?n<0 || n>1:n<-.5 || n>.5))fail("模型坐标未正确归一化");}
        for(var index:indices)if(!index.isIntegralNumber() || !index.canConvertToInt() || index.asInt()<0 || index.asInt()>=vertices.size()/3)fail("模型面索引无效");
    }
    private static void number(JsonNode node,String key,double min,double max) { var value=node.path(key); if(!value.isNumber() || !Double.isFinite(value.asDouble()) || value.asDouble()<min || value.asDouble()>max) fail("尺寸或坐标超出有效范围："+key); }
    private static void text(JsonNode node,String key,int max,boolean empty) { var value=node.path(key); if(!value.isTextual() || value.asText().length()>max || (!empty && value.asText().isBlank())) fail("场地文本无效："+key); }
    private static void fail(String message) { throw new ApiException("VENUE_LAYOUT_INVALID",message,HttpStatus.BAD_REQUEST); }
}
