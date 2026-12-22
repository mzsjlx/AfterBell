import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './sunday.css';
import './inside.css';
import './chooser.css';
import './line-icons.css';
import './nova-shared.css';
import './nova-home.css';
import './nova-study.css';
import './nova-teach.css';
import './nova-social.css';
import './nova-light.css';
import './nova-opal.css';
import './nova-opal-report.css';
import './nova-polish.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
