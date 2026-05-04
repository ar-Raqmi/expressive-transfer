import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ConvexProvider, ConvexReactClient } from 'convex/react';

// Import M3E web components
import '@m3e/web/theme';
import '@m3e/web/button-group';
import '@m3e/web/button';

// Use a placeholder if not set, we'll handle it gracefully in the App
const convexUrl = (import.meta as any).env.VITE_CONVEX_URL || "https://placeholder-url.convex.cloud";
const convex = new ConvexReactClient(convexUrl);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      {/* @ts-ignore */}
      <m3e-theme color="#FFB1C8" scheme="light" motion="expressive" contrast="standard">
        <App />
      {/* @ts-ignore */}
      </m3e-theme>
    </ConvexProvider>
  </StrictMode>,
);
