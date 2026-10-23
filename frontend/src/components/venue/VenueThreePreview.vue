<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import {
  Scene,
  PerspectiveCamera,
  Group,
  Mesh,
  Line,
  LineSegments,
  MeshStandardMaterial,
  MeshBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  CanvasTexture,
  DoubleSide,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  WebGLRenderer,
  HemisphereLight,
  DirectionalLight,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** 三维视图只读取二维方案；离开页面时释放 GPU 和事件资源，不回写场地或活动。 */
const props = defineProps({ document: { type: Object, required: true } });
const host = ref(),
  error = ref("");
const scene = new Scene(),
  camera = new PerspectiveCamera(45, 1, 0.05, 2000),
  objects = new Group();
let renderer,
  controls,
  resizeObserver,
  frame = 0,
  updateTimer,
  roomKey = "",
  disposed = false,
  needsRender = true;

function clearObjects() {
  objects.traverse((object) => {
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof Line) {
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        material.map?.dispose();
        material.dispose();
      }
    }
  });
  objects.clear();
}
function addMesh(geometry, color, x, y, z, parent = objects) {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.85 }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(width, height, length, color, x, y, z, parent) {
  return addMesh(new BoxGeometry(width, height, length), color, x, y, z, parent);
}

/** 家具尺寸和旋转均来自同一二维文档；桌牌额外贴合其所在桌面的高度。 */
function addObject(item) {
  const group = new Group();
  group.position.set(item.x, 0, item.y);
  group.rotation.y = (-item.rotation * Math.PI) / 180;
  objects.add(group);
  const width = item.width,
    length = item.length,
    height = item.height;
  if (["TABLE", "CHECKIN", "ROUND_TABLE"].includes(item.type)) {
    if (item.type === "ROUND_TABLE")
      addMesh(new CylinderGeometry(width / 2, width / 2, 0.07, 32), item.color, 0, height - 0.035, 0, group).scale.z =
        length / width;
    else box(width, 0.07, length, item.color, 0, height - 0.035, 0, group);
    for (const x of [-width * 0.35, width * 0.35])
      for (const z of [-length * 0.3, length * 0.3])
        box(0.045, Math.max(0.01, height - 0.07), 0.045, "#64717b", x, (height - 0.07) / 2, z, group);
  } else if (item.type === "CHAIR") {
    const seat = Math.min(0.45, height * 0.6);
    box(width, 0.07, length, item.color, 0, seat, 0, group);
    box(
      width,
      Math.max(0.03, height - seat),
      0.055,
      item.color,
      0,
      seat + (height - seat) / 2,
      length / 2 - 0.03,
      group,
    );
    for (const x of [-width * 0.38, width * 0.38])
      for (const z of [-length * 0.38, length * 0.38]) box(0.025, seat, 0.025, "#53606c", x, seat / 2, z, group);
  } else if (item.type === "DOOR") {
    box(0.06, height, length, item.color, -width / 2 + 0.03, height / 2, 0, group);
    box(0.06, height, length, item.color, width / 2 - 0.03, height / 2, 0, group);
    box(width, 0.06, length, item.color, 0, height - 0.03, 0, group);
  } else if (item.type === "NAMEPLATE") {
    const table = props.document.objects
      .filter((candidate) => ["TABLE", "ROUND_TABLE", "CHECKIN"].includes(candidate.type))
      .find((candidate) => {
        const angle = (-candidate.rotation * Math.PI) / 180,
          x = item.x - candidate.x,
          z = item.y - candidate.y;
        return (
          Math.abs(x * Math.cos(angle) - z * Math.sin(angle)) <= candidate.width / 2 &&
          Math.abs(x * Math.sin(angle) + z * Math.cos(angle)) <= candidate.length / 2
        );
      });
    const base = table?.height || 0;
    box(width, height, length, item.color, 0, base + height / 2, 0, group);
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 192;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = item.color;
      context.fillRect(0, 0, 512, 192);
      context.fillStyle = "#172638";
      context.font = "bold 64px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(item.label, 256, 96, 480);
      const label = new Mesh(
        new PlaneGeometry(width, height),
        new MeshBasicMaterial({ map: new CanvasTexture(canvas), side: DoubleSide }),
      );
      label.position.set(0, base + height / 2, -length / 2 - 0.001);
      group.add(label);
    }
  } else box(width, height, length, item.color, 0, height / 2, 0, group);
}
function rebuild() {
  if (!renderer || disposed) return;
  clearObjects();
  const { width, length, height } = props.document.room;
  box(width, 0.06, length, "#edf0f3", width / 2, -0.035, length / 2);
  box(width, height, 0.04, "#dce3e9", width / 2, height / 2, 0);
  box(0.04, height, length, "#e5eaef", 0, height / 2, length / 2);
  const grid = [],
    step = Math.max(width, length) > 100 ? 5 : 1;
  for (let x = 0; x <= width; x += step) grid.push(x, 0.003, 0, x, 0.003, length);
  for (let z = 0; z <= length; z += step) grid.push(0, 0.003, z, width, 0.003, z);
  objects.add(
    new LineSegments(
      new BufferGeometry().setAttribute("position", new Float32BufferAttribute(grid, 3)),
      new LineBasicMaterial({ color: "#c4cfd9" }),
    ),
  );
  props.document.objects
    .filter(
      (item) =>
        [item.x, item.y, item.width, item.length, item.height, item.rotation].every(Number.isFinite) &&
        item.width > 0 &&
        item.length > 0 &&
        item.height > 0,
    )
    .forEach(addObject);
  needsRender = true;
  const nextKey = `${width}:${length}:${height}`;
  if (roomKey !== nextKey) {
    roomKey = nextKey;
    resetCamera();
  }
}
function resetCamera() {
  const { width, length } = props.document.room,
    span = Math.max(width, length);
  camera.position.set(width / 2 + span * 0.8, span * 0.8, length / 2 + span * 0.9);
  controls?.target.set(width / 2, 0, length / 2);
  camera.far = Math.max(100, span * 10);
  camera.updateProjectionMatrix();
  controls?.update();
}
function animate() {
  if (disposed) return;
  frame = requestAnimationFrame(animate);
  if (renderer && document.visibilityState !== "hidden" && (controls?.update() || needsRender)) {
    renderer.render(scene, camera);
    needsRender = false;
  }
}
function contextLost(event) {
  event.preventDefault();
  error.value = "三维画布暂时不可用，可继续二维编辑。关闭再开启三维可重新载入。";
}
function exportImage() {
  if (!renderer) return;
  rebuild();
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob),
      anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${props.document.name}-三维预览.png`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}
onMounted(() => {
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor("#f5f7f9");
    renderer.domElement.setAttribute("aria-label", "场地三维同步预览，可拖动旋转、滚轮缩放、右键平移");
    renderer.domElement.setAttribute("role", "img");
    host.value.appendChild(renderer.domElement);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.addEventListener("change", () => {
      needsRender = true;
    });
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    scene.add(new HemisphereLight("#ffffff", "#8795a3", 2.7));
    const light = new DirectionalLight("#ffffff", 2.3);
    light.position.set(10, 20, 10);
    scene.add(light, objects);
    resizeObserver = new ResizeObserver(() => {
      if (!host.value || !renderer) return;
      const width = host.value.clientWidth,
        height = host.value.clientHeight;
      renderer.setSize(width, height);
      needsRender = true;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    });
    resizeObserver.observe(host.value);
    rebuild();
    animate();
  } catch {
    error.value = "此浏览器未提供可用的 WebGL。二维编辑和方案保存仍可使用，请在支持三维的浏览器中预览。";
  }
});
watch(
  () => props.document,
  () => {
    if (!updateTimer)
      updateTimer = setTimeout(() => {
        updateTimer = undefined;
        rebuild();
      }, 90);
  },
  { deep: true },
);
onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(updateTimer);
  cancelAnimationFrame(frame);
  resizeObserver?.disconnect();
  controls?.dispose();
  clearObjects();
  renderer?.domElement.removeEventListener("webglcontextlost", contextLost);
  renderer?.dispose();
  renderer?.forceContextLoss();
});
</script>

<template>
  <section class="venue-three">
    <div class="three-heading">
      <strong>三维同步预览</strong>
      <div>
        <button type="button" :disabled="!!error" @click="exportImage">导出三维图</button
        ><button type="button" @click="resetCamera">重置视角</button>
      </div>
    </div>
    <p v-if="error" role="status">{{ error }}</p>
    <div v-show="!error" ref="host" class="three-host" />
    <small>左键旋转 · 滚轮缩放 · 右键平移 · 示意模型，尺寸取自二维文档</small>
  </section>
</template>

<style scoped>
/* 线上界面规则按原作用域恢复；这里只负责呈现，不参与认证或业务数据处理。 */

.venue-three {
  border-top: 1px solid var(--rs-border);
  background: #f5f7f9;
}
.three-heading {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  font-size: 13px;
}
.three-heading button {
  border: 1px solid var(--rs-border);
  padding: 5px 9px;
  background: #fff;
  border-radius: 5px;
  font: inherit;
  cursor: pointer;
}
.three-host {
  height: 380px;
  min-width: 0;
  overflow: hidden;
}
.three-host canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.venue-three small,
.venue-three > p {
  display: block;
  padding: 12px 16px;
  color: var(--rs-text-secondary);
  font-size: 12px;
  line-height: 1.8;
}
</style>
