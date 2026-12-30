import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// SINGLE=1 时构建单文件 HTML（入口 JS/CSS 内联进 index.html，按需 chunk 另存 dist-single/assets/）
// 用法：node maint/tools/build-variant.mjs single
const single = process.env.SINGLE === '1';
// MOBILE=1 时只构建手机竖版门面页（mobile.html），产物在 dist-mobile/。
// 与完整站/单文件版互不覆盖——门面页供朋友圈传播，完整站仍是主应用。
const mobile = process.env.MOBILE === '1';

/**
 * 单文件版自拼（2026-12-31 v3.18.0 重写，替换 vite-plugin-singlefile）：
 *   - 入口 JS/CSS 内联进 index.html（首屏一包，与旧产物等价）；
 *   - 按需 chunk（?admin=pool 的站长管理页）**不内联**，留在 dist-single/assets/；
 *     首屏只多一个 0.2 KB 的入口导出壳 + 一张 importmap，整页 gzip 反而省 5 KB。
 *   - 代价：dist-single 要整目录部署（不能只搬 index.html 一个文件）。
 */
function inlineSinglePlugin() {
  return {
    name: 'lc-inline-single',
    enforce: 'post' as const,
    generateBundle(_opts: any, bundle: Record<string, any>) {
      const html = Object.values(bundle).find((o: any) => o.type === 'asset' && o.fileName === 'index.html');
      if (!html) return;
      let s = String(html.source);
      // CSS 全部内联
      s = s.replace(/<link[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_m: string, f: string) => {
        const css = bundle[f];
        if (!css) return _m;
        delete bundle[f];
        return '<style rel="stylesheet">' + String(css.source).replace(/<\/style>/gi, '<\\/style>') + '</style>';
      });
      // 入口 JS：内联进页面；末尾的 export{本地名 as 导出名} 改成挂到 globalThis.__lcEntry
      let entryBase = '';
      let entryExports: [string, string][] = []; // [导出名, 本地名]
      s = s.replace(/<script[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_m: string, f: string) => {
        const js = bundle[f];
        if (!js || js.type !== 'chunk') return _m;
        entryBase = f.split('/').pop() as string;
        let code = String(js.code).replace(/^\s*/, '').replace(/__VITE_PRELOAD__/g, 'void 0');
        const em = code.match(/export\{([^}]*)\};?\s*$/);
        if (em) {
          entryExports = [];
          for (const seg of em[1].split(',')) {
            const t = seg.trim();
            if (!t) continue;
            const mm = t.match(/^(.+?)\s+as\s+(.+)$/) || t.match(/^(.+)$/);
            entryExports.push([(mm![2] || mm![1]).trim(), mm![1].trim()]);
          }
          code = code.slice(0, em.index) + 'globalThis.__lcEntry={' + entryExports.map(([, local]) => JSON.stringify(local) + ':' + local).join(',') + '};';
        }
        return '<script type="module">' + code.replace(/<\/script>/gi, '<\\/script>') + '</script>';
      });
      // importmap：浏览器把 import("./xxx.js") 解析成相对「页面目录」，但 chunk 在 assets/ 下
      const imports: Record<string, string> = {};
      for (const f of Object.keys(bundle)) {
        if (!f.endsWith('.js') || f === entryBase) continue;
        imports['./' + (f.split('/').pop() as string)] = './' + f;
      }
      if (entryBase) {
        imports['./' + entryBase] = './assets/' + entryBase;
        // 入口导出壳：按需块要 import 入口的导出名，从 globalThis.__lcEntry 逐个取本地名
        const shim = 'const __E=globalThis.__lcEntry||{};' + entryExports.map(([ex, local]) => 'export const ' + ex + '=__E[' + JSON.stringify(local) + '];').join('');
        const key = 'assets/' + entryBase;
        bundle[key] = { type: 'asset', fileName: key, name: key, source: shim, needsCodeReference: false };
      }
      // importmap 必须在所有 module 脚本之前
      s = s.replace(/<script type="module"/, '<script type="importmap">' + JSON.stringify({ imports }) + '</script>\n    <script type="module"');
      html.source = s;
    },
  };
}

export default defineConfig({
  // 2026-12-31（v3.18.0）：单文件版不再用 viteSingleFile —— 它会把**所有** chunk 都内联，
  // 包括按需加载的站长管理页（白塞 7 KB gzip 回单文件，210 KB 门禁立刻爆）。
  // 改为：照常分 chunk 出文件，再用 inlineSinglePlugin 自己拼回一份 index.html，
  // 只内联入口用到的 chunk，按需 chunk 留成同目录文件（dist-single 整目录部署即可）。
  plugins: [react(), ...(single ? [inlineSinglePlugin()] : [])],
  // 2026-12-21 起不再分随身版：云环境统一（src/cloud/config.ts 只留一套），
  // 不再按构建变体注入 VITE_CLOUD_VARIANT。dist-mobile 仅为本地手机专版构建能力保留，
  // 不再单独对外部署为独立应用。
  base: './',
  resolve: {
    // 2026-12-04 性能优化：React → Preact 兼容层
    //
    // 换掉的理由很直接：React + ReactDOM 在单文件网页版里占 131 KB（min），
    // 是外部依赖里唯一的大头（其余外部依赖加起来不到 15 KB）。
    // 本项目用到的 React API 只有 useState / useMemo / useRef / useEffect /
    // useCallback / StrictMode / createRoot —— 没有 useId、useTransition、
    // useSyncExternalStore、useReducer、Suspense 这些 compat 未完全覆盖的新 API，
    // preact/compat 足以对等实现。
    //
    // 类型仍用 @types/react（改动面最小），运行时走 preact——这是 preact 官方
    // 推荐的标准换法。代价与收益都写在这里：省下的是首屏下载量，
    // 换来的是多一层兼容层，故必须有完整回归兜底（45 计算器 + 渲染 + 导出）。
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
      { find: /^react-dom$/, replacement: 'preact/compat' },
      { find: /^react\/jsx-runtime$/, replacement: 'preact/jsx-runtime' },
      { find: /^react\/jsx-dev-runtime$/, replacement: 'preact/jsx-dev-runtime' },
      { find: /^react$/, replacement: 'preact/compat' },
    ],
  },
  ...(single
    ? {
        build: {
          outDir: 'dist-single',
          emptyOutDir: true,
          chunkSizeWarningLimit: 5000,
          // 手动拆块：懒加载的站长管理页单独成 chunk；入口 chunk 名字固定为 app.js，
          // 供上面 inlineSinglePlugin 找到（否则 vite 用 index-<hash>.js 命名，内联匹配不上）
          rollupOptions: { output: { inlineDynamicImports: false } },
        },
      }
    : {}),
  ...(mobile
    ? {
        build: {
          outDir: 'dist-mobile',
          emptyOutDir: true,
          rollupOptions: {
            input: fileURLToPath(new URL('./mobile.html', import.meta.url)),
          },
        },
      }
    : {}),
  server: {
    host: true,
    port: 5173,
  },
});
