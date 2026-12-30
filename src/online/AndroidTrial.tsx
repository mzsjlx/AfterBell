import { useLayoutEffect, useRef } from 'react';
import { ChevronRight, Info, X } from 'lucide-react';
import './android-trial.css';

// Presentation only. The native client and the API independently restrict access.
export const trialVersion = /(?:^|\s)AfterBellTrial\/(\d+\.\d+\.\d+)$/.exec(navigator.userAgent)?.[1];
export const wifiTrial = !!trialVersion && location.port === '5184';
const trialBuilds: Record<string, number> = { '0.12.1': 12001, '0.12.2': 12002, '0.12.3': 12003, '0.12.4': 12004, '0.12.5': 12005 };
declare global {
  interface Window { afterBellBack?: () => boolean }
}

function back() {
  // QR approval and the paper editor have their own cancellable close actions.
  const modal = document.activeElement?.closest<HTMLDialogElement>('dialog[open]')
    ?? document.querySelector<HTMLDialogElement>('dialog[open]');
  if (modal) {
    if (modal.dispatchEvent(new Event('cancel', { cancelable: true }))) modal.close();
    return true;
  }
  // Reuse the visible buttons, including their disabled state and draft checks.
  const target = document.querySelector<HTMLButtonElement>('[data-trial-back="prompt"]')
    ?? document.querySelector<HTMLButtonElement>('[data-trial-back="page"]');
  if (!target) return false;
  target.click();
  return true;
}

export function useAndroidBack() {
  useLayoutEffect(() => {
    if (!trialVersion) return;
    window.afterBellBack = back;
    return () => { delete window.afterBellBack; };
  }, []);
}

export function AndroidTrialInfo({ account = false }: { account?: boolean }) {
  const modal = useRef<HTMLDialogElement>(null);
  if (!trialVersion) return null;
  function changeConnection() {
    if (window.confirm('更换连接会离开当前页面，未保存的内容可能丢失。继续吗？')) {
      location.assign('/__afterbell/connection');
    }
  }
  return <>
    <button type="button" className={account ? 'acc-row' : 'trial-info-link'} aria-haspopup="dialog"
      aria-label="应用信息与连接" onClick={() => modal.current?.showModal()}>
      <Info size={account ? 20 : 17} />
      <span className={account ? 'acc-row-copy' : undefined}>应用信息与连接</span>
      {account && <ChevronRight className="acc-arrow" size={17} />}
    </button>
    <dialog ref={modal} className="trial-info" aria-labelledby="trial-title">
      <button type="button" aria-label="关闭" onClick={() => modal.current?.close()}><X size={21} /></button>
      <h2 id="trial-title">应用信息与连接</h2>
      <div className="trial-version">
        <strong>铃后 · 安卓内测</strong>
        <span>{trialVersion}{trialBuilds[trialVersion] && ' (' + trialBuilds[trialVersion] + ')'}</span>
      </div>
      <dl>
        <dt>当前连接 · {wifiTrial ? 'Wi-Fi 联测' : 'USB 调试'}</dt>
        <dd dir="ltr">{location.origin}</dd>
        <dt>测试范围</dt>
        <dd>{wifiTrial ? '仅支持临时密码账号，用于师生课堂联测。' : '使用本机测试账号体验师生流程，短信为模拟发送。'}
          仅使用虚构数据。</dd>
        <dt>更新说明</dt>
        <dd>支持系统返回键和切换连接。新版安装包由测试负责人提供。</dd>
      </dl>
      <button type="button" className="primary" onClick={changeConnection}>更换连接</button>
    </dialog>
  </>;
}
