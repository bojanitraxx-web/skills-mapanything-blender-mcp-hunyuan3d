import '@fontsource-variable/archivo/wdth.css';
import './ui/style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { Studio, StudioContext } from './ui/state.ts';

const studio = new Studio();
if (import.meta.env.DEV) (window as unknown as { linx: Studio }).linx = studio;
createRoot(document.getElementById('root')!).render(<StrictMode><StudioContext value={studio}><App /></StudioContext></StrictMode>);
