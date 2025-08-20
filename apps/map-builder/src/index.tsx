import './polyfills';    // ← must come first

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import App from './App';
import Landing from './pages/Landing';

const useLanding = process.env.REACT_APP_USE_LANDING === 'true';


ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        {useLanding ? (
          <>
            {/* Landing-enabled mode */}
            <Route path="/" element={<Landing />} />
            <Route path="/app/*" element={<App />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          /* Landing-disabled mode: App handles all routes */
          <Route path="/*" element={<App />} />
        )}
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);