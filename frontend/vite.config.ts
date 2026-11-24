import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { mountainProjection } from "./race-engine/variants/mountain-projection-build";

// 彩排复用已上线山体模型的渲染类，正式构建和开发服务共用同一静态入口。
const mountain = mountainProjection();

// 版本只从当前检出的源码生成，工作区有未提交改动时明确标记，避免把开发构建冒作已发布提交。
function sourceVersion() {
  try {
    return { revision: execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim(),
      dirty: Boolean(execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim()), builtAt: new Date().toISOString() };
  } catch { return { revision: "unknown", dirty: true, builtAt: new Date().toISOString() }; }
}

// 本地开发服务只监听回环地址，并把 /api 原样代理到 Spring Boot。
export default defineConfig(({ mode }) => ({
  define: { __RUNSHANG_BUILD__: JSON.stringify(sourceVersion()), __RACE_MOUNTAIN_PROJECTION__: JSON.stringify(mountain.entryPath) },
  // H5 静态文件可由自有 HTTPS 网关提供，避免共享域名的静态规则截走请求；业务路径仍固定在 /hwpx/。
  base: mode === "hwpx" ? process.env.H5_ASSET_BASE || "/hwpx/" : "/",
  plugins: [vue(), mountain.plugin, {
    name: "precompressed-static-assets",
    apply: "build",
    // 压缩最终落盘的公共脚本和样式，保留本机已验证的传输优化及原文件回退。
    writeBundle(options, bundle) {
      for (const asset of Object.values(bundle)) {
        if (!/\.(js|css)$/.test(asset.fileName)) continue;
        const filename = resolve(options.dir!, asset.fileName);
        const source = readFileSync(filename);
        const compressed = brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
        if (compressed.length < source.length) writeFileSync(`${filename}.br`, compressed);
      }
    },
  }],
  // 独立动画页与管理端同源部署，样式、渲染循环和演示数据留在 iframe 内。
  build: { rollupOptions: { input: [
    fileURLToPath(new URL("./index.html", import.meta.url)),
    fileURLToPath(new URL("./race-engine/variants/index.html", import.meta.url)),
  ] } },
  // Art 裁剪等第三方组件共用应用的 Vue 运行时，避免依赖内部副本破坏组件上下文。
  resolve: { dedupe: ["vue"] },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // 产物、测试下载和静态许可证不需要热更新；Windows临时文件占用不能使开发监听器退出。
    watch: { ignored: ["**/dist-hwpx/**", "**/public/licenses/**", "**/test-results*/**", "**/playwright-report/**"] },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: false,
      },
    },
  },
  // 构建产物预览同样不对局域网或公网暴露。
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
}));
