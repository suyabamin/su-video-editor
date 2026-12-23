import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles/global.css';
import { ErrorBoundary } from './features/errorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={<div>Initialization error. See console.</div>}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);