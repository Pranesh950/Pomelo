import {lazy, StrictMode, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import {Analytics} from '@vercel/analytics/react';
import App from './App.tsx';
const AdminDashboard = lazy(() => import('./components/AdminDashboard.tsx'));
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/startup/:id" element={<App />} />
        <Route path="/about" element={<App />} />
        <Route path="/api-docs" element={<App />} />
        <Route path="/blog" element={<App />} />
        <Route path="/blog/:slug" element={<App />} />
        <Route path="/category/:slug" element={<App />} />
        <Route path="/startups" element={<App />} />
        <Route path="/launch" element={<App />} />
        <Route path="/launch/submit" element={<App />} />
        <Route path="/launch/:launchId" element={<App />} />
        <Route path="/login" element={<App />} />
        <Route path="/signup" element={<App />} />
        <Route path="/admin" element={<Suspense fallback={null}><AdminDashboard /></Suspense>} />
      </Routes>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);
