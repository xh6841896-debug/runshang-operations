import assets from './font-assets.json';

export const defaultFont = '"Noto Sans SC"';
const bundledChinese = [
  ['noto-sans-sc', 'Noto Sans SC', '思源黑体'], ['noto-serif-sc', 'Noto Serif SC', '思源宋体'],
  ['ma-shan-zheng', 'Ma Shan Zheng', '马善政毛笔楷书'], ['zcool-xiaowei', 'ZCOOL XiaoWei', '站酷小薇体'],
  ['zcool-qingke-huangyou', 'ZCOOL QingKe HuangYou', '站酷庆科黄油体'], ['zcool-kuaile', 'ZCOOL KuaiLe', '站酷快乐体'],
] as const;
export type FontCategory = '中文' | '无衬线' | '衬线' | '手写与装饰' | '等宽' | '我的字体';
export type FontOption = { value: string; label: string; name: string; category: FontCategory; license?: string };
const styles: Record<string, FontCategory> = {
  'sans-serif': '无衬线', serif: '衬线', handwriting: '手写与装饰', display: '手写与装饰', monospace: '等宽',
};
const base = import.meta.env.BASE_URL;
const families = new Map<string, { option: FontOption; url?: string; stylesheet?: boolean }>();
const requests = new Map<string, Promise<unknown>>();

for (const [id, name, label] of bundledChinese) {
  const value = JSON.stringify(name);
  families.set(value, { option: { value, name, label, category: '中文', license: base + 'licenses/canvas-fonts/' + id + '.txt' } });
}
for (const [id, name, classification, , source] of assets as [string, string, string, string, string?][]) {
  const chinese = !(classification in styles);
  const value = JSON.stringify(name);
  const distributedInParts = chinese && !source;
  families.set(value, {
    option: { value, label: chinese ? classification : name, name, category: chinese ? '中文' : styles[classification]!,
      license: base + 'licenses/canvas-fonts/' + id + '.txt' },
    url: base + 'canvas-fonts/' + (distributedInParts ? id + '/font.css' : id + '.woff2'), stylesheet: distributedInParts,
  });
}
export const commercialFonts = [...families.values()].map(({ option }) => option).sort((a,b) => a.label.localeCompare(b.label, 'zh-CN'));
export const chineseFontCount = commercialFonts.filter(font => font.category === '中文').length;

// 只加载选中的字库；中文保留上游 unicode-range，以便浏览器按所用字形读取分包。
function registerFont(value: string) {
  const asset = families.get(value);
  if (!asset?.url) return Promise.resolve();
  let request = requests.get(value);
  if (!request) {
    const url = asset.url;
    request = asset.stylesheet
      ? new Promise<void>((resolve, reject) => {
          const sheet = document.createElement('link');
          sheet.rel = 'stylesheet';
          sheet.href = url;
          sheet.onload = () => resolve();
          sheet.onerror = () => { sheet.remove(); reject(new Error('字库样式加载失败')); };
          document.head.append(sheet);
        })
      : new FontFace(asset.option.name, 'url("' + url + '") format("woff2")').load().then(face => document.fonts.add(face));
    requests.set(value, request);
    void request.catch(() => requests.delete(value));
  }
  return request;
}
const localId = /^"RS Font ([a-f0-9-]{36})"$/;
export function fontStack(value: string) {
  const safe = families.has(value) || localId.test(value) || value === 'KaiTi, serif' || value === 'sans-serif';
  return (safe ? value : defaultFont) + (value === defaultFont ? ', sans-serif' : ', ' + defaultFont + ', sans-serif');
}

type LocalFont = { id: string; name: string };
let opening: Promise<IDBDatabase> | undefined;
const localFaces = new Map<string, FontFace>();

// 本地字体只在当前浏览器保存，草稿仅记录字体标识，不传输文件本身。
function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('runshang-design-fonts', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('names', { keyPath: 'id' });
        open.result.createObjectStore('files');
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    void opening.catch(() => { opening = undefined; });
  }
  return opening;
}
function resultOf<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function localOption(font: LocalFont): FontOption {
  return { label: font.name, name: font.name, value: JSON.stringify('RS Font ' + font.id), category: '我的字体' };
}
export async function listLocalFonts() {
  const db = await database();
  const fonts: LocalFont[] = await resultOf(db.transaction('names').objectStore('names').getAll());
  return fonts.map(localOption);
}
export async function loadFont(value: string) {
  const id = localId.exec(value)?.[1];
  if (!id) { await registerFont(value); return; }
  if (localFaces.has(id)) return;
  const db = await database();
  const data: ArrayBuffer | undefined = await resultOf(db.transaction('files').objectStore('files').get(id));
  if (!data) throw new Error('当前设备找不到草稿中的本地字体');
  if (localFaces.has(id)) return;
  const face = await new FontFace('RS Font ' + id, data).load();
  if (!localFaces.has(id)) { document.fonts.add(face); localFaces.set(id, face); }
}
export async function importLocalFont(file: File) {
  const name = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
  if (!name || name === file.name || file.size > 50 * 1024 * 1024) throw new Error('请选择 50 MB 以内的 TTF、OTF、WOFF 或 WOFF2 文件。');
  const font = { id: crypto.randomUUID(), name };
  const data = await file.arrayBuffer();
  const face = await new FontFace('RS Font ' + font.id, data).load();
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['names', 'files'], 'readwrite');
    transaction.objectStore('names').add(font);
    transaction.objectStore('files').add(data, font.id);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
  document.fonts.add(face);
  localFaces.set(font.id, face);
  return localOption(font);
}
