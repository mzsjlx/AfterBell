import { useEffect, useRef, useState } from 'react';
import { Monitor, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { RequestFailure, type Controls, type User } from './auth';
import { trialVersion } from './AndroidTrial';
import type { components } from './generated/api';
import './qr.css';

type Status = components['schemas']['QrStatusDto'];
type Challenge = components['schemas']['QrStartDto'];
const invalid = '登录码已失效，请在电脑上重新生成。';
const approved = '已确认，请回到电脑完成登录。';
const transient = (error: unknown) => !(error instanceof RequestFailure)
  || error.status === 408 || error.status === 429 || (error.status ?? 0) >= 500;
const message = (error: unknown) => error instanceof RequestFailure && error.message
  ? error.message : '暂时无法连接，请重试。';

export function QrComputer({auth, notice}: {auth: Controls; notice: () => void}) {
  const [ok, consent] = useState(false);
  const [current, update] = useState<Challenge>();
  const [waiting, wait] = useState(false);
  const [cancelUncertain, setCancelUncertain] = useState(false);
  const [hint, say] = useState('');
  const api = useRef(auth);
  api.current = auth;
  const id = current?.id;
  const alive = useRef(false);
  const pending = useRef<string | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // A new password or SMS sign-in also invalidates any outstanding QR.
      if (pending.current) void api.current.qr('qr-cancel',{id:pending.current}).catch(()=>{});
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let timer: number;
    // The server also expires a challenge after two minutes. Stop displaying
    // the code even if the computer goes offline throughout that interval.
    function finish(text: string) {
      if (cancelled || pending.current !== id) return;
      pending.current = undefined;
      update(undefined);
      say(text);
    }
    const expiry = window.setTimeout(() => finish('登录码已失效，请重新生成。'), 120000);
    async function poll() {
      if (!id || cancelled || pending.current !== id) return;
      try {
        const status = await api.current.qr('qr-status',{id});
        if (cancelled || pending.current !== id) return;
        if (['expired','cancelled','used'].includes(status.state)) {
          finish(status.state === 'cancelled' ? '扫码登录已取消。' : '登录码已失效，请重新生成。');
          return;
        }
        update(prev => prev?.id === id ? {...prev,...status} : prev);
        say('');
      } catch (error) {
        if (cancelled || pending.current !== id) return;
        if (!transient(error)) {
          finish('登录码已失效，请重新生成。');
          return;
        }
        say('连接中断，正在重试…');
      }
      timer = window.setTimeout(poll, 1800);
    }
    timer = window.setTimeout(poll, 1000);
    return () => { cancelled=true; window.clearTimeout(timer); window.clearTimeout(expiry); };
  },[id]);

  async function create() {
    wait(true);
    say('');
    setCancelUncertain(false);
    try {
      const result = await auth.qr('qr-start',{consent:ok,trialVersion:'trial-v2'});
      if (!alive.current) { void auth.qr('qr-cancel',{id:result.id}).catch(()=>{}); return; }
      pending.current = result.id;
      update(result);
    } catch (error) { say(message(error)); }
    finally { wait(false); }
  }
  async function cancel() {
    if (!id) return;
    wait(true);
    try {
      await auth.qr('qr-cancel',{id});
      if (pending.current !== id) return;
      pending.current = undefined;
      update(undefined);
      say('扫码登录已取消。');
    } catch {
      if (pending.current === id) setCancelUncertain(true);
    }
    finally { wait(false); }
  }

  return <div className="qr-computer login-form">
    {!current ? <>
      <div className="qr-guide"><QrCode size={38} /><strong>在手机上确认</strong>
        <p>电脑将使用公共设备模式，闲置 15 分钟后退出。</p>
      </div>
      <div className="consent">
        <label><input type="checkbox" aria-label="已阅读并同意体验须知" checked={ok}
          disabled={waiting} onChange={e=>consent(e.target.checked)} />已阅读并同意</label>
        <button type="button" onClick={notice}>《体验须知》</button>
      </div>
      <button className="primary" type="button" disabled={waiting || !ok} onClick={create}>生成登录码</button>
    </> : <>
      <div className="qr-guide">
        {current.state==='pending' ? <>
          <QRCodeSVG role="img" aria-label="电脑登录二维码" level="M" marginSize={4} size={176}
            value={location.origin + location.pathname + '#bell-qr=' + current.scan} />
          <p>用手机相机扫码，2 分钟内有效。</p>
        </> : <strong>{current.state==='approved' ? '手机已确认' : '请在手机上确认'}</strong>}
        <strong>核对码 <span className="qr-match">{current.matchCode}</span></strong>
      </div>
      {current.state==='approved' && !cancelUncertain && <button type="button" disabled={auth.busy || waiting} className="primary"
        onClick={()=>auth.post('qr-exchange',{id:current.id})}>登录此电脑</button>}
      <button type="button" disabled={auth.busy || waiting} className="back-login" onClick={cancel}>取消扫码登录</button>
    </>}
    {current && cancelUncertain ? <p role="alert" className="hint">取消尚未确认，请重试。</p>
      : hint && <p role="status" className="hint">{hint}</p>}
  </div>;
}

// Read the fragment only into memory. Remove it even if the phone still
// needs to sign in. It is never sent as a URL parameter or saved in storage.
function takeScan() {
  if (!location.hash.startsWith('#bell-qr=')) return;
  const scan = /^#bell-qr=([a-f0-9]{64})$/.exec(location.hash)?.[1];
  history.replaceState(history.state,'',location.pathname + location.search);
  return scan ?? '';
}

export function QrReceiver({auth,user}: {auth: Controls; user?: User | null}) {
  const [scan, change] = useState(takeScan);
  useEffect(()=>{
    function incoming() {
      const next = takeScan();
      if (next !== undefined) change(next);
    }
    window.addEventListener('hashchange',incoming);
    return ()=>window.removeEventListener('hashchange',incoming);
  },[]);
  if (scan === undefined || user === undefined) return null;
  if (!user || !scan) return <aside className="qr-prompt" role="status">
    {scan ? '请先登录手机账号，再确认电脑登录。' : invalid}
    <button type="button" data-trial-back={trialVersion && 'prompt'} onClick={()=>change(undefined)}>{scan ? '取消' : '关闭'}</button>
  </aside>;
  return <QrConfirm key={scan+user.sessionId+user.active?.memberId} scan={scan} auth={auth} user={user} done={()=>change(undefined)}/>;
}

function QrConfirm({scan,auth,user,done}: {scan:string; auth:Controls; user:User; done:()=>void}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [status, set] = useState<Status>();
  const [error, fail] = useState<{text:string; retry:boolean}>();
  const [attempt, retry] = useState(0);
  const [busy, wait] = useState(false);
  const api = useRef(auth);
  api.current = auth;
  useEffect(()=>{
    const dialog = modal.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);

  // A lost decision response does not prove failure. A retry inspects the
  // same challenge from the same session and never replays the decision.
  useEffect(()=>{
    let closed = false;
    api.current.qr('qr-scan',{scan}).then(result=>{
      if(!closed) set(result);
    },e=>{if(!closed) fail({text:message(e), retry:transient(e)});});
    return ()=>{closed=true;};
  },[scan,attempt]);

  useEffect(()=>{
    if (busy || !status || !['scanned','approved'].includes(status.state)) return;
    const remaining = Date.parse(status.expiresAt) - Date.now();
    // A server-confirmed active code can appear past due on a skewed clock.
    const timer = window.setTimeout(() => set({...status, state:'expired'}),
      remaining > 0 ? Math.min(remaining, 120000) : 120000);
    return ()=>window.clearTimeout(timer);
  },[status,busy]);

  async function decide(approve:boolean) {
    if (busy || status?.state !== 'scanned') return;
    wait(true);
    try {
      const result = await auth.qr('qr-decide',{scan,approve});
      if (!modal.current?.open) return;
      if (result.state !== (approve ? 'approved' : 'cancelled')) return set(result);
      auth.notify(approve ? approved : '已拒绝电脑登录。');
      done();
    } catch(e) {
      set(undefined);
      fail({text:transient(e) ? '暂未收到结果，请重新核对。' : message(e), retry:transient(e)});
    }
    finally { wait(false); }
  }
  function close() {
    if (busy) return;
    if (status?.state === 'scanned') void decide(false);
    else done();
  }
  return <dialog ref={modal} className="qr-dialog" aria-labelledby="qr-title"
    onCancel={e=>{e.preventDefault(); close();}}>
    <h2 id="qr-title"><Monitor size={22} aria-hidden="true"/>确认电脑登录</h2>
    {error ? <>
      <p role="alert">{error.text}</p>
      {error.retry && <button className="primary" type="button" onClick={()=>{
        fail(undefined);
        retry(n=>n+1);
      }}>重新核对</button>}
    </> : status?.state==='scanned' ? <>
      <div className="qr-info">
        <p>登录账号 <bdi>{user.name}</bdi></p>
        <p>公共设备 <bdi>{status.device}</bdi></p>
      </div>
      <p className="qr-check">核对码 <strong className="qr-match">{status.matchCode}</strong></p>
      <p className="qr-warning">请核对电脑上的数字，若非本人操作请拒绝。</p>
      <button className="primary" type="button" disabled={busy} onClick={()=>decide(true)}>确认登录</button>
    </> : <p role="status">{!status ? '正在核对登录请求…' : status.state==='approved' ? approved
      : status.state==='cancelled' ? '扫码登录已取消。' : invalid}</p>}
    <button type="button" className="back-login" disabled={busy} onClick={close}>
      {status?.state==='scanned' ? '拒绝登录' : '关闭'}
    </button>
  </dialog>;
}
