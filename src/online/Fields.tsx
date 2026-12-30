import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Eye, EyeOff, KeyRound, MessageSquareText, Smartphone, type LucideIcon } from 'lucide-react';
import type { Controls } from './auth';

type FieldProps = ComponentProps<'input'> & {
  label: string;
  icon?: LucideIcon;
  children?: ReactNode;
};

export function Field({ label, icon: Icon, children, type, ...props }: FieldProps) {
  const [visible, toggle] = useState(false);
  const EyeIcon = visible ? EyeOff : Eye;
  return (
    <div className="input-row" data-field={label}>
      {Icon && <Icon size={19} aria-hidden="true" />}
      <input aria-label={label} placeholder={label} required type={visible ? 'text' : type} {...props} />
      {type === 'password' &&
        <button type="button" className="eye" aria-label={(visible ? '隐藏' : '显示') + label}
          aria-pressed={visible} onClick={() => toggle(!visible)}>
          <EyeIcon size={18} />
        </button>}
      {children}
    </div>
  );
}

export function Password({ label = '当前密码', name = 'password' }) {
  return <Field icon={KeyRound} label={label} type="password" name={name} autoComplete="current-password" maxLength={128} />;
}

export function NewPassword() {
  return <>
    <Field label="新密码" icon={KeyRound} type="password" name="newPassword" autoComplete="new-password"
      placeholder="新密码，10 至 128 位" minLength={10} maxLength={128} />
    <Field label="确认新密码" icon={KeyRound} type="password" name="repeat" autoComplete="new-password"
      minLength={10} maxLength={128} />
  </>;
}

export function read(form: HTMLFormElement) {
  const data = new FormData(form);
  return (name: string) => String(data.get(name) ?? '');
}

export function PhoneCode({ auth, label = '手机号', prefix = '', purpose = 'login' }: {
  auth: Controls;
  label?: string;
  prefix?: '' | '原手机' | '新手机';
  purpose?: 'login' | 'bind' | 'reset';
}) {
  const phone = useRef<HTMLInputElement>(null);
  const [seconds, setSeconds] = useState(0);
  const old = prefix === '原手机';
  const codeLabel = prefix + '验证码';

  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  return <>
    <Field ref={phone} icon={Smartphone} label={label} name={old ? 'oldPhone' : 'phone'} type="tel"
      autoComplete="tel-national" inputMode="numeric" maxLength={11} pattern="1[3-9][0-9]{9}" title="请填写 11 位手机号" />
    <Field icon={MessageSquareText} label={codeLabel} name={old ? 'oldCode' : 'code'} type="text"
      autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" title="请填写 6 位验证码">
      <button type="button" className="send" aria-label={'获取' + codeLabel}
        disabled={seconds > 0 || auth.busy} onClick={async () => {
          if (!phone.current?.reportValidity()) return;
          if (await auth.sendCode(phone.current.value, purpose)) setSeconds(60);
        }}>
        {seconds ? seconds + 's' : '获取验证码'}
      </button>
    </Field>
  </>;
}

export function Submit({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return <button type="submit" className={danger ? 'primary danger' : 'primary'}>{children}</button>;
}
