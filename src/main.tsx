import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {ProjectionDisplay} from './components/desktop/Projection';
// Keep the cascade identical when switching roles or loading a page for the first time.
import './components/mobile/account.css';
import './components/mobile/study-sheets.css';
import './components/mobile/study-sun.css';
import './components/mobile/study-paper.css';
import './components/mobile/mobileHome.css';
import './components/assistant/bunny.css';
import './components/assistant/sun-listener.css';
import './components/mobile/extension-notebook.css';
import './components/mobile/daylight-live.css';
import './components/mobile/st-journal.css';
import './components/desktop/tools.css';
import './components/mobile/letter-chat.css';
import './components/desktop/progress.css';
import './components/desktop/inbox.css';
import './components/desktop/bellDesk.css';
import './components/desktop/quiz.css';
import './components/mobile/sun-ledger.css';
import './components/assistant/chat.css';
import './components/mobile/sun-folio.css';
import './components/mobile/research.css';
import './components/desktop/researchDesk.css';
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
import './components/desktop/desktop.css';
import './components/desktop/courses.css';
import './components/desktop/homework.css';
import './components/desktop/live.css';
import './components/desktop/polish.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.hash === '#projection' ? <ProjectionDisplay /> : <App />}
  </StrictMode>
);

// Start the app with system fonts even when the remote stylesheet is slow.
document.getElementById('afterbell-fonts')?.setAttribute('rel', 'stylesheet');
