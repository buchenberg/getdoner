import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerGtdTools } from './webmcp/gtdTools';
import './index.css';

// Progressive enhancement: no-op unless the browser implements WebMCP.
void registerGtdTools();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
