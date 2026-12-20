/**
 * 手机专版构建入口 —— 与完整站共用同一个 App（H5 单架构）。
 * 2026-12-20 起主站/随身版合一：不再维护独立的 MobileLanding 双份界面；
 * 2026-12-21 起云环境也统一（不再注入 VITE_CLOUD_VARIANT），此入口只差 HTML 标题。
 * 该构建产物（dist-mobile）仅为本地手机专版能力保留，不再单独对外部署为独立应用。
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initSharePayload } from './core/share';
import './index.css';

const root = createRoot(document.getElementById('root')!);
/* 分享载荷可能压缩过，解压是异步的：读完再渲染，App 启动时才一次定好路由与参数 */
initSharePayload().catch(() => null).finally(() => {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
