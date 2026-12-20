/**
 * 手机竖版门面页入口 —— 与完整工具站（main.tsx）分开打包。
 * 门面页：紫金风格、7 大类折叠分组、可当场计算、底部二维码引流到完整站。
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import './mobile.css';
import { MobileLanding } from './components/MobileLanding';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { initSharePayload } from './core/share';

const root = createRoot(document.getElementById('root')!);
/* 分享载荷可能压缩过，解压是异步的：读完再渲染，启动时才一次定好路由与参数 */
initSharePayload().catch(() => null).finally(() => {
  root.render(
    <StrictMode>
      <MobileLanding />
      <ThemeSwitcher />
    </StrictMode>,
  );
});
