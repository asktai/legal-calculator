import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ThemeSwitcher />
  </StrictMode>,
);
