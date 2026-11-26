import React from 'react';
import ReactDOM from 'react-dom/client';
import '../styles/tokens.css';
import '../styles/global.css';
import { MascotApp } from './MascotApp.js';

ReactDOM.createRoot(document.getElementById('mascot-root')!).render(
  <React.StrictMode>
    <MascotApp />
  </React.StrictMode>,
);
