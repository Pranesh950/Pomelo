import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import {Analytics} from '@vercel/analytics/react';
import App from './App.tsx';
import AdminDashboard from './components/AdminDashboard.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/startup/:id" element={<App />} />
        <Route path="/micro/:id" element={<App />} />
        <Route path="/about" element={<App />} />
        <Route path="/api-docs" element={<App />} />
        <Route path="/blog" element={<App />} />
        <Route path="/blog/:slug" element={<App />} />
        <Route path="/category/:slug" element={<App />} />
        <Route path="/giveaway" element={<App />} />
        <Route path="/startups" element={<App />} />
        <Route path="/launch" element={<App />} />
        <Route path="/launch/submit" element={<App />} />
        <Route path="/login" element={<App />} />
        <Route path="/signup" element={<App />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);
