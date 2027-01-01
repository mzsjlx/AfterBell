import { useRef, useState } from 'react';
import { ChevronLeft, UserRound, X } from 'lucide-react';
import { Field, NewPassword, Password, PhoneCode, read, Submit } from './Fields';
import { QrComputer } from './QrLogin';
import { TrialNotice } from './Privacy';
import { trialVersion, wifiTrial } from './AndroidTrial';
import type { Controls } from './auth';

export function Login({ auth }: { auth: Controls }) {
  const passwordOnly = wifiTrial || document.documentElement.dataset.lessonTrial === 'password';
  const [mode, choose] = useState<'phone' | 'password' | 'qr' | 'reset'>(passwordOnly || trialVersion ? 'password' : 'phone');
  const notice = useRef<HTMLDialogElement>(null);
  const resetting = mode === 'reset';
  function toggle(view: typeof mode) {
    auth.notify('');
    choose(view);
  }

  return <>
    <h1>{resetting ? '找回密码' : '欢迎来到铃后'}</h1>
    {passwordOnly && <p className="trial-signin">Wi-Fi 联测 · 仅限临时密码账号</p>}
    {!resetting && !passwordOnly && <div className="modes login-methods">
      <button type="button" disabled={auth.busy} aria-pressed={mode === 'phone'} onClick={() => toggle('phone')}>手机号登录</button>
      <button type="button" disabled={auth.busy} data-trial-back={trialVersion && mode === 'qr' ? 'page' : undefined}
        aria-pressed={mode === 'password'} onClick={() => toggle('password')}>密码登录</button>
      <button type="button" disabled={auth.busy} aria-pressed={mode === 'qr'} onClick={() => toggle('qr')}>扫码登录</button>
    </div>}
    {mode === 'qr' ? <QrComputer auth={auth} notice={() => notice.current?.showModal()} /> :
    <form className="login-form" method="post" onSubmit={event => {
      event.preventDefault();
      const get = read(event.currentTarget);
      const personal = !!get('personal');
      const phone = get('phone');
      const code = get('code');
      if (mode === 'password') {
        auth.post('password', { account: get('account').trim(), password: get('password'), personal, consent: !!get('consent'), trialVersion:'trial-v2' });
      } else if (resetting) {
        if (get('newPassword') !== get('repeat')) return auth.notify('两次输入的新密码不一致');
        auth.post('reset', { phone, code, newPassword: get('newPassword') }, () => {
          choose('password');
          auth.notify('密码已重置，请重新登录');
        });
      } else {
        auth.post('phone', { phone, code, personal, consent: !!get('consent'), trialVersion:'trial-v2' });
      }
    }}>
      <fieldset disabled={auth.busy}>
        <div className="fields" key={mode}>
          {mode === 'password' ? <>
            <Field label="账号" placeholder={passwordOnly ? '临时账号' : '账号或手机号'} icon={UserRound} name="account"
              autoComplete="username" maxLength={128} autoCapitalize="off" spellCheck={false} />
            <Password label="密码" />
          </> : <PhoneCode auth={auth} purpose={resetting ? 'reset' : 'login'} />}
          {resetting && <NewPassword />}
        </div>
        {!resetting && <>
          <div className="options">
            <label><input type="checkbox" name="personal" />这是我的个人设备</label>
            {!passwordOnly && <button type="button" onClick={() => toggle('reset')}>忘记密码</button>}
          </div>
          <div className="consent">
            <label>
              <input type="checkbox" name="consent" required aria-label="已阅读并同意体验须知" />
              已阅读并同意
            </label>
            <button type="button" onClick={() => notice.current?.showModal()}>《体验须知》</button>
          </div>
        </>}
        <Submit>{resetting ? '重置密码' : '登录'}</Submit>
        {resetting && <button type="button" className="back-login" data-trial-back={trialVersion && 'page'} onClick={() => toggle('password')}>
          <ChevronLeft size={17} />返回登录
        </button>}
        {mode !== 'password' && <p className="hint">
          {import.meta.env.DEV && <>请用虚构手机号，验证码仅发至本机<br /></>}
          {mode === 'phone' && '首次验证手机号将自动注册'}
        </p>}
      </fieldset>
    </form>}
    <dialog ref={notice} aria-labelledby="notice-title">
      <h2 id="notice-title">体验须知</h2>
      <button type="button" aria-label="关闭" onClick={() => notice.current?.close()}><X size={21} /></button>
      <TrialNotice />
      <button type="button" className="primary" onClick={() => notice.current?.close()}>知道了</button>
    </dialog>
  </>;
}
