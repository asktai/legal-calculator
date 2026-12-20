import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { initSharePayload } from './core/share';
import './index.css';

const root = createRoot(document.getElementById('root')!);
/* 分享载荷可能压缩过，解压是异步的：读完再渲染，App 启动时才一次定好路由与参数 */
initSharePayload().catch(() => null).finally(() => {
  root.render(
    <StrictMode>
      <App />
      <ThemeSwitcher />
    </StrictMode>,
  );
});
