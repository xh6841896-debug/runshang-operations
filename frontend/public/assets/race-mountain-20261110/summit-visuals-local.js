import { B as BufferGeometry, au as Float32BufferAttribute, y as MeshBasicMaterial, f as Vector3, E as Mesh, U as Group, Y as OrthographicCamera, ae as Scene } from "./three.module-BlCLdoYv.js";

const RIBBON_COLUMNS = 7;

// 色带以等弧长横截面生成。角色、进度点和缩略图直接取同一列中心点。
export function createRouteSpine(sections) {
  const centers = sections.map(section => new Vector3(...section.slice(9, 12)));
  const last = centers.length - 1;
  return {
    getPointAt(fraction) {
      const step = Math.max(0, Math.min(1, fraction)) * last;
      const row = Math.min(last - 1, Math.floor(step));
      return centers[row].clone().lerp(centers[row + 1], step - row);
    },
  };
}

// 贴图的旗杆会把整张图的中心推偏，使用脚底像素确定人物的落脚锚点。
export function mascotFoot(ctx, width, height) {
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const threshold = Math.max(5, Math.round(width * .105));
  let bottom = -1;
  let center = 0;
  let weight = 0;
  for (let y = height - 1; y >= height * .74; y--) {
    if (bottom >= 0 && y < bottom - 12) break;
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const solid = x < width && pixels[(y * width + x) * 4 + 3] >= 155;
      if (solid && start < 0) start = x;
      if (solid || start < 0) continue;
      const length = x - start;
      if (length >= threshold) {
        if (bottom < 0) bottom = y;
        center += (start + (length - 1) / 2) * length;
        weight += length;
      }
      start = -1;
    }
  }
  return weight ? [(center / weight + .5) / width, (height - 1 - bottom) / height] : [.5, 0];
}



// 赛道截面来自 Blender 高模。着色器沿同一张带面画出暗底、双边灯和循环扫光。
export function createRouteBand(sections, color, lane, startSection) {
  const positions = sections.flat();
  const uv = [];
  const faces = [];
  for (let row = 0; row < sections.length; row++) {
    for (let column = 0; column < RIBBON_COLUMNS; column++) {
      // 入场点以前的引道使用负进度，保持连续并且不显示计分刻度。
      uv.push(column / (RIBBON_COLUMNS - 1), (row - startSection) / (sections.length - 1 - startSection));
      if (row + 1 === sections.length || column + 1 === RIBBON_COLUMNS) continue;
      const index = row * RIBBON_COLUMNS + column;
      const next = index + RIBBON_COLUMNS;
      faces.push(index, next, index + 1, next, next + 1, index + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  const uniforms = {
    raceClock: { value: 0 },
    raceProgress: { value: 0 },
    racePhase: { value: lane * .173 },
  };
  const material = new MeshBasicMaterial({
    color,
    side: 2,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 raceUV;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nraceUV = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", [
        "#include <common>",
        "varying vec2 raceUV;",
        "uniform float raceClock;",
        "uniform float raceProgress;",
        "uniform float racePhase;",
      ].join("\n"))
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float edge = abs(raceUV.x * 2.0 - 1.0);",
        "float pavement=1.0-smoothstep(.51,.66,edge);",
        "float rails=1.0-smoothstep(.035,.128,abs(edge-.48));",
        "float halo=.22*(1.0-smoothstep(.45,1.0,edge));",
                "float progress = (1.0-smoothstep(raceProgress-.0025,raceProgress+.004,raceUV.y))*step(.002,raceProgress);",
        "float gate = 1.0-smoothstep(.015,.052,abs(fract(raceUV.y*10.0+.5)-.5));",
        "gate *= step(.016,raceUV.y)*step(raceUV.y,.984)*pavement;",
        "float head = 1.0-smoothstep(.002,.014,abs(raceUV.y-raceProgress));",
        "head *= step(.003,raceProgress)*(1.0-step(.998,raceProgress))*pavement;",
        "float phase = fract(raceUV.y * 2.3 - raceClock * .63 + racePhase);",
        "float comet = smoothstep(.38, .95, phase) * (1.0 - smoothstep(.962, 1.0, phase));",
        "float core=(1.0-smoothstep(.10,.45,edge))*comet;",
        "vec3 team = diffuseColor.rgb;",
        "vec3 paving = mix(vec3(.012,.027,.065),team,.15+progress*.68);",
        "vec3 lamp=mix(team*.62,mix(team,vec3(.93,.97,1.0),.15+comet*.24),progress);",
        "diffuseColor.rgb = mix(team, paving, pavement);",
                "diffuseColor.rgb = mix(diffuseColor.rgb,lamp,max(rails*.93,core*(.18+.71*progress)));",
        "diffuseColor.rgb = mix(diffuseColor.rgb,mix(team*.67,vec3(.95,.99,1.0),progress*.88),gate*(.37+.39*progress));",
        "diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.92,.99,1.0),head*.94);",
        "diffuseColor.a *= max(pavement * (.91 + .08 * progress), halo);",
      ].join("\n"));
  };
  return { geometry, material, uniforms };
}

// 低地高度来自原 FBX，旋转时以双线性插值贴合引道，无需对整座山逐帧做碰撞查询。
export function stageGroundSampler({minX,minZ,width,depth,size,levels}) {
  const last = size - 1;
  return (x,z) => {
    const col = (x-minX) * last / width;
    const row = (z-minZ) * last / depth;
    if (col<0 || row<0 || col>last || row>last) return 0;
    const i = Math.min(last-1,Math.floor(col));
    const j = Math.min(last-1,Math.floor(row));
    const u = col-i;
    const v = row-j;
    const offset = j*size+i;
    const a = levels[offset]*(1-u)+levels[offset+1]*u;
    const b = levels[offset+size]*(1-u)+levels[offset+size+1]*u;
    return (a*(1-v)+b*v)/100;
  };
}

export function drawSummitHundred(ctx,x,y,alpha) {
  if(alpha<=0) return;
  ctx.save();
  ctx.translate(x+29,y-38);
  ctx.globalAlpha=alpha;
  ctx.lineWidth=1.4;
  ctx.strokeStyle="#ffdc92";
  ctx.fillStyle="#163053ea";
  ctx.beginPath();
  ctx.roundRect(-29,-15,58,28,13);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle="#fff3c7";
  ctx.font="800 19px Arial";
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.fillText("100",0,0);
  ctx.restore();
}


export const SUMMIT_RETURN_END=2.78;
const PLANTED_AT=.72;
const BEAM_START=.93;
const BEAM_END=1.64;
const RETURN_START=1.67;

function ease(value) {
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

// 每支队伍独立计时，结束后保留已插旗状态。
export function summitPhase(seconds) {
  const planted=seconds>=PLANTED_AT;
  const press=ease((seconds-.14)/(PLANTED_AT-.14));
  const absorb=ease((seconds-BEAM_START)/(BEAM_END-BEAM_START));
  const returnAge=seconds-RETURN_START;
  return {
    planted,
    press,
    absorb,
    pose:planted?2:1,
    summitAlpha:1-absorb,
    beam:ease((seconds-BEAM_START+.09)/.18)*(1-ease((seconds-BEAM_END+.13)/.24)),
    impact:seconds-PLANTED_AT,
    returnAge,
    reveal:ease((returnAge-.18)/(SUMMIT_RETURN_END-RETURN_START-.18)),
  };
}

// 插旗使用福小窗动作图集里的整帧。读取该帧的透明边界和脚底，保持原始身体比例。
export function actionFrame(atlas,index) {
  const cell=Math.floor(atlas.width/4);
  const first=document.createElement("canvas");
  first.width=cell;
  first.height=atlas.height;
  const ctx=first.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(atlas,index*cell,0,cell,atlas.height,0,0,cell,atlas.height);
  const rgba=ctx.getImageData(0,0,cell,atlas.height).data;
  let left=cell,right=0,top=atlas.height,bottom=0;
  for (let y=0;y<atlas.height;y++) {
    for (let x=0;x<cell;x++) {
      if (rgba[(y*cell+x)*4+3]<120) continue;
      left=Math.min(left,x);
      right=Math.max(right,x);
      top=Math.min(top,y);
      bottom=Math.max(bottom,y);
    }
  }
  const image=document.createElement("canvas");
  image.height=240;
  image.width=Math.round(240*(right-left+1)/(bottom-top+1));
  const crop=image.getContext("2d",{willReadFrequently:true});
  crop.drawImage(first,left,top,right-left+1,bottom-top+1,0,0,image.width,image.height);
  return {image,aspect:image.width/image.height,foot:mascotFoot(crop,image.width,image.height)};
}

function poleGeometry() {
  const vertices=[];
  const faces=[];
  for(const [height,radius] of [[0,.036],[1.55,.036],[1.56,.075],[1.68,.018]]) {
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      vertices.push(Math.cos(angle)*radius,height,Math.sin(angle)*radius);
    }
  }
  for(let row=0;row<3;row++){
    for(let i=0;i<8;i++){
      const a=row*8+i;
      const b=row*8+(i+1)%8;
      faces.push(a,b,a+8,b,b+8,a+8);
    }
  }
  const shape=new BufferGeometry();
  shape.setAttribute("position",new Float32BufferAttribute(vertices,3));
  shape.setIndex(faces);
  return shape;
}

// 旗杆固定在峰面上，旗布沿杆到外缘的振幅逐步加大。
export function makeSummitFlag(color,lane) {
  const group=new Group();
  const pole=new Mesh(poleGeometry(),new MeshBasicMaterial({color:"#fff0c0",side:2,toneMapped:false}));
  group.add(pole);
  const segments=18;
  const positions=[];
  const uv=[];
  const faces=[];
  for(let i=0;i<=segments;i++) {
    const u=i/segments;
    positions.push(.025+.98*u,1.54-.10*u,0,.025+.98*u,.98+.10*u,0);
    uv.push(u,1,u,0);
    if(i<segments) faces.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  }
  const fabric=new BufferGeometry();
  fabric.setAttribute("position",new Float32BufferAttribute(positions,3));
  fabric.setAttribute("uv",new Float32BufferAttribute(uv,2));
  fabric.setIndex(faces);
  const time={value:0};
  const material=new MeshBasicMaterial({color,side:2,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.flagTime=time;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nuniform float flagTime; varying float flagFold; varying vec2 flagUV;")
      .replace("#include <begin_vertex>",[
        "#include <begin_vertex>",
        "flagUV=uv;",
        "float breeze=uv.x*8.4-flagTime*4.2;",
        "transformed.z+=(sin(breeze)*.14+sin(breeze*1.72)*.048)*uv.x;",
        "transformed.y+=sin(breeze+.7)*.077*uv.x;",
        "flagFold=.82+.18*cos(breeze)*uv.x;",
      ].join("\n"));
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float flagFold; varying vec2 flagUV;")
      .replace("#include <color_fragment>",[
        "#include <color_fragment>",
        "float stripe=smoothstep(.93,.975,flagUV.y)*.42;",
        "diffuseColor.rgb=mix(diffuseColor.rgb*flagFold,vec3(1.0,.95,.82),stripe);",
      ].join("\n"));
  };
  group.add(new Mesh(fabric,material));
  group.visible=false;
  return {group,clock:seconds=>{time.value=seconds+lane*.43;}};
}

// 由屏幕投影定位山顶光柱。轮廓与底座的出场光束一致，颜色沿用队伍色。
export function drawSummitBeam(ctx,x,y,color,alpha,clock) {
  if(alpha<=0) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.globalCompositeOperation="screen";
  ctx.globalAlpha=alpha;
  const glow=ctx.createLinearGradient(0,-185,0,0);
  glow.addColorStop(0,color+"08");
  glow.addColorStop(.31,color+"25");
  glow.addColorStop(.74,color+"64");
  glow.addColorStop(1,"#effcffb8");
  ctx.fillStyle=glow;
  ctx.filter="blur(4px)";
  ctx.beginPath();
  ctx.moveTo(-12,-185);
  ctx.bezierCurveTo(-19,-131,-35,-61,-52,-1);
  ctx.quadraticCurveTo(0,17,52,-1);
  ctx.bezierCurveTo(35,-61,19,-131,12,-185);
  ctx.closePath();
  ctx.fill();
  ctx.filter="none";
  ctx.strokeStyle=color+"ae";
  ctx.lineWidth=1.7;
  ctx.beginPath();
  ctx.ellipse(0,0,48,11,0,0,Math.PI*2);
  ctx.stroke();
  ctx.fillStyle="#eaffff";
  for(let i=0;i<13;i++) {
    const travel=(clock*1.34+i*.079)%1;
    ctx.globalAlpha=alpha*Math.sin(Math.PI*travel)*.71;
    ctx.fillRect(Math.sin(i*2.4)*(46-30*travel),-172*travel,2,4);
  }
  ctx.restore();
}

export function drawPlantImpact(ctx,x,y,color,age) {
  if(age<0 || age>.41) return;
  const p=age/.41;
  ctx.save();
  ctx.translate(x,y);
  ctx.globalAlpha=(1-p)*.75;
  ctx.strokeStyle=color;
  ctx.lineWidth=1.9;
  ctx.beginPath();
  ctx.ellipse(0,0,6+p*27,2+p*7,0,0,Math.PI*2);
  ctx.stroke();
  ctx.fillStyle="#fff0be";
  for(let i=0;i<7;i++) ctx.fillRect(Math.cos(i*2.4)*p*37,-Math.abs(Math.sin(i*2.4))*p*24,2,2);
  ctx.restore();
}

// 回到底座时从脚底向上揭开贴图，延续开场的出场方式。
export function drawReturnedMascot(ctx,x,y,frame,height,progress) {
  if(progress<=0) return;
  const width=height*frame.aspect;
  const bottom=y+height*frame.foot[1];
  ctx.save();
  ctx.globalAlpha=Math.min(1,progress*2.3);
  ctx.beginPath();
  ctx.rect(x-width,bottom-height*progress,width*2,height*progress+1);
  ctx.clip();
  ctx.drawImage(frame.image,x-width*frame.foot[0],bottom-height,width,height);
  ctx.restore();
}


// 低面数缩略山体来自主山的高度数据，用同一个 WebGL 上下文烘出透明三维底图。
function renderMinimapTerrain(renderer, camera, ground, width, height) {
  const positions = [];
  const faces = [];
  const divisions = 64;
  const stride = divisions + 1;
  for (let row = 0; row <= divisions; row++) {
    for (let col = 0; col <= divisions; col++) {
      const x = 30 * col / divisions - 15;
      const z = 30 * row / divisions - 15;
      positions.push(x, ground(x, z), z);
      if (row < divisions && col < divisions) {
        const a = row * stride + col;
        faces.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new MeshBasicMaterial({
    color: "#65ccfa", transparent: true, depthWrite: false, toneMapped: false,
  });
  material.onBeforeCompile = shader => {
    const varyings = "varying vec3 miniGround;\nvarying vec3 miniNormal;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + varyings)
      .replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "miniGround = position;",
        "miniNormal = normalize(normalMatrix * normal);",
      ].join("\n"));
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + varyings)
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "vec3 n = normalize(miniNormal);",
        "float light = max(0.0, dot(n, normalize(vec3(-.46,.66,.59))));",
        "float rim = pow(1.0 - abs(n.z), 2.2);",
        "float contour = 1.0 - smoothstep(.018,.10,abs(fract(miniGround.y * 1.12) - .5));",
        "float footing = 1.0 - smoothstep(11.6,15.0,length(miniGround.xz));",
        "float summit = smoothstep(.08,7.8,miniGround.y);",
        "diffuseColor.rgb *= .37 + .68 * light + .34 * contour;",
        "diffuseColor.a *= footing * (.23 + .19 * summit + .26 * rim + .19 * contour);",
      ].join("\n"));
  };

  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  const target = renderer.domElement;
  const canvas = Object.assign(document.createElement("canvas"), {width, height});
  renderer.setViewport(0, target.height - height, width, height);
  renderer.setScissor(0, target.height - height, width, height);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  canvas.getContext("2d").drawImage(target, 0, 0, width, height, 0, 0, width, height);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, target.width, target.height);
  geometry.dispose();
  material.dispose();
  return canvas;
}

function trace(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let index = 1; index < points.length; index++) ctx.lineTo(...points[index]);
}

// 五条线路使用同一三维相机投影，背坡虚线和前坡实线表达空间层次。
export function createTerrainMinimap(renderer, ground, summit, paths, colors) {
  const width = 368, height = 208, halfWidth = 16.6;
  const halfHeight = halfWidth * height / width;
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .1, 100);
  // 低斜视角保留峰尖轮廓，也把背坡起点留在峰顶下方。
  const heading = 218 * Math.PI / 180;
  const incline = 26 * Math.PI / 180;
  camera.position.set(36 * Math.sin(heading), 2.2 + 36 * Math.tan(incline), 36 * Math.cos(heading));
  camera.lookAt(0, 2.2, 0);
  camera.updateMatrixWorld(true);
  const terrain = renderMinimapTerrain(renderer, camera, ground, width, height);
  const project = point => {
    const {x, y} = point.clone().project(camera);
    return [(x + 1) * width / 2, (1 - y) * height / 2];
  };
  const steps = 96;
  const tracks = paths.map((path, index) => {
    const middle = path.getPointAt(.45).sub(summit);
    const depth = middle.x * camera.position.x + middle.z * camera.position.z;
    return {
      index, depth, rear: depth < 0,
      points: Array.from({length: steps + 1}, (_, step) => project(path.getPointAt(step / steps))),
    };
  }).sort((a, b) => a.depth - b.depth);

  return (ctx, scores, active, alpha, seconds) => {
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(19, 163);
    ctx.globalAlpha = alpha;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.drawImage(terrain, 0, 0);
    const markers = [];
    for (const {index, points, rear} of tracks) {
      const progress = Math.max(0, Math.min(1, scores[index] / 100));
      const color = colors[index];
      const anchor = project(paths[index].getPointAt(progress));
      markers.push({index, color, anchor, x: anchor[0], y: anchor[1]});
      ctx.setLineDash(rear ? [4.6, 3.1] : []);
      trace(ctx, points);
      ctx.strokeStyle = "#071c43d9";
      ctx.lineWidth = rear ? 3.5 : 4.7;
      ctx.stroke();
      ctx.strokeStyle = color + (rear ? "bb" : "de");
      ctx.lineWidth = rear ? 1.7 : 2.5;
      ctx.stroke();
      if (progress > 0) {
        trace(ctx, points.slice(0, Math.floor(progress * steps) + 1).concat([anchor]));
        ctx.strokeStyle = color;
        ctx.lineWidth = index === active ? 3.7 : rear ? 2.25 : 3;
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // 同时到峰顶的圆点稍微错开，并用短线指出各自的真实进度位置。
    for (let pass = 0; pass < 4; pass++) {
      markers.forEach((a, index) => {
        for (const b of markers.slice(index + 1)) {
          const dx = b.x - a.x, dy = b.y - a.y;
          const distance = Math.hypot(dx, dy);
          if (distance >= 15) continue;
          const shift = (15 - distance) / 2;
          const ux = distance ? dx / distance : 1;
          const uy = distance ? dy / distance : 0;
          a.x -= ux * shift;
          a.y -= uy * shift;
          b.x += ux * shift;
          b.y += uy * shift;
        }
      });
    }

    for (const {index, color, anchor, x, y} of markers) {
      if (Math.hypot(x - anchor[0], y - anchor[1]) > 1.5) {
        trace(ctx, [anchor, [x, y]]);
        ctx.strokeStyle = color + "ba";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const focused = index === active;
      const pulse = .5 + .5 * Math.sin(seconds * 4.6 - index * .61);
      const radius = (focused ? 14 : 10) + pulse * 3.6;
      const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, color + "e5");
      light.addColorStop(.42, color + "79");
      light.addColorStop(1, color + "00");
      ctx.fillStyle = light;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    // 先叠加所有光晕，再画清晰的圆点，避免亮色掩盖相邻队伍。
    for (const {index, color, x, y} of markers) {
      ctx.beginPath();
      ctx.arc(x, y, index === active ? 5.2 : 4.25, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 3.1;
      ctx.strokeStyle = "#071c43";
      ctx.stroke();
      ctx.lineWidth = 1.35;
      ctx.strokeStyle = "#eafaff";
      ctx.stroke();
    }
    ctx.restore();
  };
}
