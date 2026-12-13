import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { CrashScreen } from './components/CrashScreen.tsx';
import './index.css';
import './powercards/power-card.css';
import './powercards/looks.css';
import { attachTilt } from './powercards/power-card.js';
import { applyTheme } from './hooks/useTheme.ts';

attachTilt(); // holo tilt on hover / drag for every .pc-card
applyTheme(undefined); // screens outside a tournament (login, lists, practice) use the default theme

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing');

createRoot(root).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
);
