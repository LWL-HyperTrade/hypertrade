import './polyfills';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isCustomHost } from './lib/customHost';
import { CustomHostForward } from './ui/CustomHostForward';
import './index.css';

const el = document.getElementById('root');
if (!el) throw new Error('Missing #root');

createRoot(el).render(
  <StrictMode>
    {isCustomHost() ? <CustomHostForward /> : <App />}
  </StrictMode>,
);
