import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import {Analytics} from '@vercel/analytics/react';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/startup/:id" element={<App />} />
        <Route path="/about" element={<App />} />
        <Route path="/api-docs" element={<App />} />
      </Routes>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);
