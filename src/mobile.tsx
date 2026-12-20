/**
 * 随身版入口 —— 与完整站共用同一个 App（H5 单架构）。
 * 2026-12-20 起主站/随身版合一：不再维护独立的 MobileLanding 双份界面，
 * 两入口只差 HTML 标题与 VITE_CLOUD_VARIANT 云环境（见 vite.config.ts）。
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
