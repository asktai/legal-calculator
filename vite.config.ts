import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';

// SINGLE=1 时构建自包含单文件 HTML（所有 JS/CSS/动态 chunk 内联），产物在 dist-single/
// 用法：npx cross-env SINGLE=1 vite build 或 SINGLE=1 npx vite build
const single = process.env.SINGLE === '1';
// MOBILE=1 时只构建手机竖版门面页（mobile.html），产物在 dist-mobile/。
// 与完整站/单文件版互不覆盖——门面页供朋友圈传播，完整站仍是主应用。
const mobile = process.env.MOBILE === '1';

export default defineConfig({
  plugins: [react(), ...(single ? [viteSingleFile()] : [])],
  // 云服务按构建变体隔离：随身版连随身版环境，完整站/单文件版连完整站环境。
  // 两套 publicConfig 集中在 src/cloud/config.ts，这里只注入选择用的标记。
  define: {
    'import.meta.env.VITE_CLOUD_VARIANT': JSON.stringify(mobile ? 'mobile' : ''),
  },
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
