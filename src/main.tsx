import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>
);

const viteEnv = ((import.meta as any).env ?? {}) as {
    PROD?: boolean;
    BASE_URL?: string;
};

if ('serviceWorker' in navigator && viteEnv.PROD) {
    window.addEventListener('load', () => {
        const base = viteEnv.BASE_URL || './';
        const swUrl = `${base.endsWith('/') ? base : `${base}/`}sw.js`;
        navigator.serviceWorker.register(swUrl).catch(() => {
            // ignore SW registration errors in private/restricted tabs
        });
    });
}