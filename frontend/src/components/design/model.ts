import { defaultFont } from './fonts';

export const shapes = {
  rect: '矩形', rounded: '圆角矩形', ellipse: '椭圆', triangle: '三角形', diamond: '菱形',
  star: '五角星', line: '直线', arrow: '右箭头', hexagon: '六边形', heart: '爱心',
} as const;
export type Shape = keyof typeof shapes;
export type Edge = 'left' | 'right' | 'top' | 'bottom';
export type Layer = {
  name: string; x: number; y: number; width: number; height: number;
  font: string; size: number; color: string; png?: string; text?: string; shape?: Shape;
  crop?: Partial<Record<Edge, number>>; ratioLocked?: boolean; locked?: boolean; hidden?: boolean;
  angle?: number; opacity?: number; flip?: boolean; bold?: boolean; italic?: boolean; underline?: boolean;
  lineHeight?: number; letterSpacing?: number; align?: 'left' | 'center' | 'right';
  effect?: 'shadow' | 'outline'; effectColor?: string; group?: string;
};
export type CanvasDraft = { width: number; height: number; background: string; layers: Layer[] };
export function createLayer(name: string): Layer {
  return { name, x: 0, y: 0, width: 1, height: 1, font: defaultFont, size: 80, color: '#ffffff' };
}

const paths = new Map<Shape, Path2D>();
// 形状用同一条归一化路径绘制和命中测试，透明拐角仍可点选下层。
export function shapePath(kind: Shape) {
  let path = paths.get(kind);
  if (path) return path;
  if (kind === 'ellipse') {
    path = new Path2D();
    path.ellipse(.5, .5, .5, .5, 0, 0, Math.PI * 2);
  } else {
    const outlines: Record<Exclude<Shape,'ellipse'>, string> = {
      rect: 'M0 0H1V1H0Z',
      rounded: 'M.12 0H.88Q1 0 1 .12V.88Q1 1 .88 1H.12Q0 1 0 .88V.12Q0 0 .12 0Z',
      triangle: 'M.5 0L1 1H0Z', diamond: 'M.5 0L1 .5.5 1 0 .5Z',
      star: 'M.5 0L.62 .34 1 .38 .71 .62 .81 1 .5 .78 .19 1 .29 .62 0 .38 .38 .34Z',
      line: 'M0 0H1V1H0Z', arrow: 'M0 .3H.62V0L1 .5 .62 1V.7H0Z',
      hexagon: 'M.25 0H.75L1 .5 .75 1H.25L0 .5Z',
      heart: 'M.5 .98C.4 .88 0 .61 0 .3 0 .13 .12 .04 .27 .04 .4 .04 .47 .14 .5 .2 .53 .14 .6 .04 .73 .04 .88 .04 1 .13 1 .3 1 .61 .6 .88 .5 .98Z',
    };
    path = new Path2D(outlines[kind]);
  }
  paths.set(kind, path);
  return path;
}

const color = /^#[0-9a-f]{6}$/i;
export function validDimensions(w: number, h: number) {
  return Number.isSafeInteger(w) && Number.isSafeInteger(h) && Math.min(w,h) > 0 && Math.max(w,h) <= 16384 && w*h <= 64000000;
}
// 草稿只允许自包含的位图数据；阻止草稿悄悄请求外部图片，也避免无效尺寸使渲染中断。
export function readDraft(input: unknown): CanvasDraft {
  if (!input || typeof input !== 'object') throw new Error('草稿格式错误');
  const {width,height,layers,background} = input as CanvasDraft;
  if (!validDimensions(width,height) || !Array.isArray(layers) || (background && !color.test(background))) throw new Error('画布尺寸或背景错误');
  for (const item of layers) {
    if (!item || typeof item.name !== 'string' || typeof item.font !== 'string' || !color.test(item.color) ||
      ![item.x,item.y,item.width,item.height,item.size,item.angle ?? 0,item.opacity ?? 100,item.lineHeight ?? 1.2,item.letterSpacing ?? 0].every(Number.isFinite) ||
      Math.min(item.width,item.height,item.size,item.lineHeight ?? 1.2) <= 0 ||
      (item.png !== undefined && (typeof item.png !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(item.png))) ||
      (item.text !== undefined && typeof item.text !== 'string') ||
      (item.shape !== undefined && !Object.hasOwn(shapes,item.shape)) ||
      (item.group !== undefined && (typeof item.group !== 'string' || !item.group)) ||
      (item.crop && !Object.values(item.crop).every(value => Number.isInteger(value) && value >= 0))) throw new Error('图层数据错误');
  }
  return {width,height,background:background || '',layers};
}

export const layouts = [
  { id: 'conference', name: '会议主视觉', format: '横版 · 1920 × 1080', width: 1920, height: 1080, background: '#152d47', ink: '#ffffff', accent: '#f2bd78', title: '企业服务大会', subtitle: '交流经验 · 共创合作', footer: '活动日期   /   举办地点' },
  { id: 'poster', name: '活动招募海报', format: '竖版 · 1080 × 1920', width: 1080, height: 1920, background: '#e8eee6', ink: '#203932', accent: '#578068', title: '活动报名', subtitle: '邀请你一同参与', footer: '报名截止日期   /   活动地点' },
  { id: 'social', name: '方形宣传卡', format: '方形 · 1080 × 1080', width: 1080, height: 1080, background: '#f5ece0', ink: '#492a1c', accent: '#a75232', title: '活动预告', subtitle: '本周活动安排', footer: '了解详情 · 欢迎参加' },
  { id: 'signage', name: '签到导视', format: '横版 · 1600 × 900', width: 1600, height: 900, background: '#23403d', ink: '#f7f2e8', accent: '#9fcbab', title: '来宾签到', subtitle: '请按指引前往签到处', footer: '主办单位   /   会场名称' },
] as const;

// 模板由项目内的可编辑文字和图形生成，草稿只保存普通图层。
export function fromLayout(template: typeof layouts[number]): CanvasDraft {
  const {width,height,background,ink,accent,title,subtitle,footer} = template;
  const left = Math.round(width * .1);
  return {width,height,background,layers:[
    {...createLayer('装饰图形'),shape:'ellipse',color:accent,opacity:25,
      x:width*.61,y:height*.12,width:width*.47,height:width*.47},
    {...createLayer('标题装饰线'),shape:'line',color:accent,x:left,y:height*.27,width:width*.09,height:8},
    {...createLayer('主标题'),text:title,color:ink,bold:true,x:left,y:height*.36,size:Math.round(width*.09)},
    {...createLayer('副标题'),text:subtitle,color:ink,x:left,y:height*.58,size:Math.round(width*.037)},
    {...createLayer('活动信息'),text:footer,color:ink,x:left,y:height*.84,size:Math.round(width*.025)},
  ]};
}
