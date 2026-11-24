import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** 从已交付的山体制品生成只提供渲染类的入口，保留模型、赛道和独立预览入口原样。 */
export function mountainProjection() {
  const folder = "assets/race-mountain-20261110";
  const root = new URL("../../public/"+folder+"/", import.meta.url);
  const entry = readFileSync(new URL("index-animation-local.js",root),"utf8");
  const mount = 'Rd.createRoot(document.getElementById("root")).render(lt.createElement(kd,null));';
  if (!entry.includes(mount)) throw new Error("山体预览入口已更新，请核对投屏渲染类的入口");
  const library = entry.replace(mount,"");
  const hash = (data:string) => createHash("sha256").update(data).digest("hex").slice(0,12);
  const shared = `projection-library-${hash(library)}.js`;
  const stage = readFileSync(new URL("mountain-stage-animation-local.js",root),"utf8");
  const imported = '"./index-animation-local.js"';
  if (!stage.includes(imported)) throw new Error("山体渲染模块入口已更新");
  const source = stage.replace(imported,`"./${shared}"`);
  const entryPath = `${folder}/projection-stage-${hash(source)}.js`;
  const files = new Map([[entryPath,source],[`${folder}/${shared}`,library]]);
  const plugin:Plugin = {
    name:"race-mountain-projection",
    // 开发与正式构建用同一转换结果，正式静态缓存由文件内容摘要隔离。
    configureServer(server) {
      server.middlewares.use((request,response,next)=>{
        const path=request.url?.split("?")[0]?.slice(1);
        const output=path?files.get(path):undefined;
        if(output===undefined)return next();
        response.setHeader("Content-Type","text/javascript; charset=utf-8");
        response.end(output);
      });
    },
    generateBundle() {
      for(const [fileName,content] of files)this.emitFile({type:"asset",fileName,source:content});
    },
  };
  return {plugin,entryPath};
}
