import { BufferGeometry, Float32BufferAttribute } from "three";

/** 桌布由贴合桌面的顶片和连续的下垂面组成，褶皱向布边逐渐加深，无需加载外部贴图。 */
export function tableclothGeometry(width: number, depth: number, height: number, round: boolean) {
  const vertices = [0, height + .004, 0], indices: number[] = [];
  const segments = round ? 64 : 48, rows = 5;
  const drop = height * (round ? .89 : .78);
  const amplitude = Math.min(.026, depth * .07, width * .07, height * .045);
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    for (let i = 0; i < segments; i++) {
      const phase = 2 * Math.PI * i / segments;
      let x = Math.cos(phase), z = Math.sin(phase);
      if (!round) {
        // 每边均匀取点，保留长桌四角；余量形成微微外翻的垂边。
        const side = Math.floor(i / (segments / 4)), s = 2 * (i % (segments / 4)) / (segments / 4) - 1;
        [x, z] = ([[1,s],[-s,1],[-1,-s],[s,-1]] as const)[side]!;
      }
      const fold = amplitude * t * t * (.65 + .7 * Math.cos(phase * (round ? 14 : 12)) + .2 * Math.sin(phase * 7));
      vertices.push(x * (width / 2 + .008 + fold), height + .004 - drop * t + t * t * fold * .6, z * (depth / 2 + .008 + fold));
      const index = 1 + row * segments + i, next = 1 + row * segments + (i + 1) % segments;
      if (row === 0) indices.push(0, next, index);
      else indices.push(index-segments,next-segments,index,next-segments,next,index);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
