import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import {Analytics} from '@vercel/analytics/react';
import App from './App.tsx';
import BlogIndex from './components/BlogIndex.tsx';
import BlogPost from './components/BlogPost.tsx';
import AdminDashboard from './components/AdminDashboard.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/startup/:id" element={<App />} />
        <Route path="/about" element={<App />} />
        <Route path="/api-docs" element={<App />} />
        <Route path="/blog" element={<BlogIndex />} />
        <Route path="/blog/:slug" element={<BlogPost />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);
