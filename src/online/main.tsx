import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { CircleAlert, Cloud, CloudOff, LoaderCircle, RefreshCw, X } from 'lucide-react';
import hero from '../../public/student-assets/desktop/sun-student.webp?url';
import { Account } from './Account';
import { AndroidTrialInfo, useAndroidBack } from './AndroidTrial';
import { Brand, ThemeButton, useAppearance } from './Appearance';
import { useMobileViewport } from './mobile-navigation';
import { Login } from './Login';
import { QrReceiver } from './QrLogin';
import { identity, useSession } from './auth';
import '../components/mobile/account.css';
import './online.css';
import './profile.css';
import './mobile-recovery.css';

function OnlineEntry() {
  useAndroidBack();
  const mobile=useMobileViewport();
  const { me, failed, verifying, reconnect, controls } = useSession();
  const appearance = useAppearance(me?.user && !me.user.personal ? me.user.sessionId : undefined);
  const state = me?.user ? 'signed-in' : me ? 'signed-out' : failed ? 'error' : 'loading';

  useEffect(() => {
    if (!controls.message || state !== 'signed-in') return;
    const timer = window.setTimeout(() => controls.notify(''), 4500);
    return () => window.clearTimeout(timer);
  }, [controls.message, controls.notify, state]);

  return (
    <main data-state={state} data-theme={appearance.theme} data-verifying={verifying || undefined}>
      {verifying && <div role="status" className="recovery-check"><LoaderCircle size={19}/>正在核对身份</div>}
      {me?.user
        ? <Account key={identity(me)} auth={controls} user={me.user} appearance={appearance} />
        : <div className="entry">
            <div className="sky" aria-hidden="true">
              {appearance.theme === 'sunny' ? <img src={hero} alt="" /> : <i className="pet" />}
            </div>
            <header>
              <Brand />
              {!mobile && <ThemeButton appearance={appearance} />}
            </header>
            <section className="entry-panel">
              <div className="connection" role="status" aria-live="polite">
                {me && !controls.disconnected ? <><Cloud size={17} /><span>已连接</span><span>未登录</span></>
                  : failed || controls.disconnected ? <><CloudOff size={17} />未连接</>
                  : <><LoaderCircle size={17} />正在连接</>}
              </div>
              {me && controls.message && <div className="recovery-note" role="alert">
                <CircleAlert size={17}/><span>{controls.message}</span>
                <button type="button" aria-label="关闭提示" onClick={()=>controls.notify('')}><X size={17}/></button>
              </div>}
              {me ? <Login auth={controls} /> : failed ?
                <div className="recovery-start">
                  <h1>暂时无法连接</h1>
                  <p>{controls.disconnected ? '网络已断开，联网后会自动重连。' : '请检查网络，稍后重试。'}</p>
                  <button className="primary" type="button" onClick={() => reconnect()}>
                    <RefreshCw size={18} />重试
                  </button>
                </div> : <h1>欢迎来到铃后</h1>}
              <AndroidTrialInfo />
            </section>
          </div>}
      <QrReceiver auth={controls} user={me?.user} />
      {me?.user && controls.message && <div role="alert" className="message">{controls.message}</div>}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<OnlineEntry />);
