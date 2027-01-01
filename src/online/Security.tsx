import { useEffect, useState } from 'react';
import { Laptop, LockKeyhole, Monitor, RefreshCw, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react';
import type { Controls, Device, User } from './auth';
import { NewPassword, Password, PhoneCode, read, Submit } from './Fields';

export function SecurityForm({ page, auth, user, done, mobile, cancel }: {
  mobile?: boolean;
  cancel?: () => void;
  page: 'bind' | 'password' | 'remove';
  auth: Controls;
  user: User;
  done: (message: string) => void;
}) {
  const binding = page === 'bind';
  const changing = page === 'password';
  const submit = <Submit danger={page === 'remove'}>{binding ? '确认绑定' : changing ? '保存密码' : '提交注销申请'}</Submit>;
  return (
    <form method="post" data-draft onSubmit={event => {
      event.preventDefault();
      const get = read(event.currentTarget);
      const password = get('password');
      const code = get('code');
      if (binding) {
        auth.post('bind', {
          phone: get('phone'), code, ...(user.phone ? { oldCode: get('oldCode') } : { password }),
        }, () => done('绑定手机已更新'));
      } else {
        const proof = user.hasPassword ? { password } : { code };
        if (changing) {
          if (get('newPassword') !== get('repeat')) return auth.notify('两次输入的新密码不一致');
          auth.post('change-password', { ...proof, newPassword: get('newPassword') }, () => done('密码已更新'));
        } else if (window.confirm('确认提交注销申请？申请提交后将等待处理。')) {
          auth.post('delete-request', proof, () => done('注销申请已提交'));
        }
      }
    }}>
      <fieldset disabled={auth.busy}>
        {mobile && <section className="acc-form-heading">
          {binding?<Smartphone/>:changing?<LockKeyhole/>:<ShieldCheck/>}
          <div>{binding?'当前绑定手机号':'当前账号'}<strong>{binding?user.phone || '未绑定':user.phone || user.account || user.name}</strong></div>
        </section>}
        {(!mobile || !binding || !user.phone) && <p className="info">
          <ShieldCheck size={19} />
          {binding ? (user.phone ? '当前绑定 ' + user.phone : '先验证登录密码，再绑定手机号。')
            : changing ? '保存后，其他登录设备将退出。' : '提交后将等待处理。账号和历史资料不会立即删除。'}
        </p>}
        <div className="fields">
          {binding
            ? user.phone ? <PhoneCode label="原手机号" prefix="原手机" auth={auth} /> : <Password />
            : user.hasPassword ? <Password /> : <PhoneCode label="当前手机号" auth={auth} />}
          {binding && <PhoneCode label="新手机号" prefix="新手机" purpose="bind" auth={auth} />}
          {changing && <NewPassword />}
        </div>
        {cancel ? <div className="pcsecure-actions">
          <button type="button" onClick={cancel}>取消</button>
          {submit}
        </div> : submit}
      </fieldset>
    </form>
  );
}

function format(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short', hour12: false });
}

export function Devices({ auth, mobile, desktop }: { auth: Controls; mobile?: boolean; desktop?: boolean }) {
  const [devices, show] = useState<Device[]>([]);
  // After a break, read the list again. A remote sign-out may have
  // succeeded even if its response never reached this device.
  useEffect(() => {
    if (!auth.disconnected) auth.loadDevices(show);
  }, [auth.disconnected]);
  const current = devices.find(device=>device.current);
  const shown = mobile || desktop ? devices.filter(device=>!device.current) : devices;
  const icon = (device:Device) => /Android|iOS|iPhone|手机|移动/.test(device.device) ? Smartphone : Laptop;
  const CurrentIcon=current && icon(current);
  const NetworkIcon=auth.disconnected ? WifiOff : Wifi;
  return <section>
    {desktop && current && <section className="pcsecure-card pcsecure-device">
      <Monitor aria-hidden="true"/>
      <div><strong>当前设备</strong>
        <details><summary>{current.device} · {current.personal?'个人设备':'公共设备'}</summary>
          <small>{format(current.createdAt)} 登录</small>
          <small>最近使用 {format(current.lastSeenAt)}</small>
          <small>最晚到期 {format(current.expiresAt)}</small>
        </details>
      </div>
      <span className="pcsecure-tag">{auth.disconnected?'上次同步':'正在使用'}</span>
    </section>}
    {mobile && current && CurrentIcon && <section className="acc-device">
      <div className="acc-device-icon"><CurrentIcon size={52}/></div>
      <h3>{current.device}</h3>
      <span><NetworkIcon size={15}/>{auth.disconnected ? '上次同步' : '本机在线'} · {current.personal?'个人设备':'公共设备'}</span>
      <details><summary>登录详情</summary>
        <small>{format(current.createdAt)} 登录</small>
        <small>最近使用 {format(current.lastSeenAt)}</small>
        <small>最晚到期 {format(current.expiresAt)}</small>
      </details>
    </section>}
    <div className="device-heading">
      <span>{mobile || desktop?'其他设备':'当前有效的登录'}</span>
      <button type="button" onClick={() => auth.disconnected ? auth.refresh() : auth.loadDevices(show)} disabled={auth.busy}>
        <RefreshCw size={16} />刷新
      </button>
    </div>
    <ul className="acc-group devices">
      {!current && <li role="status">{auth.busy ? '正在读取设备…' : '未能读取设备，请刷新。'}</li>}
      {mobile && current && !shown.length && <li>暂无其他登录设备</li>}
      {desktop && current && !shown.length && <li className="pcsecure-empty">
        <i className="pet" aria-hidden="true"/>暂无其他登录设备
      </li>}
      {shown.map(device => {
        const Icon = icon(device);
        return <li key={device.id}>
          <Icon size={24} />
          <div>
            <strong>{device.device}</strong>
            <small>{device.personal ? '个人设备' : '公共设备'} · {format(device.createdAt)} 登录</small>
            <small>最近使用 {format(device.lastSeenAt)}</small>
            <small>最晚到期 {format(device.expiresAt)}</small>
          </div>
          {device.current ? <b>本机</b> : <button type="button" disabled={auth.busy} onClick={() => {
            if (window.confirm('确认将这台设备退出登录？')) {
              auth.post('revoke', { sessionId: device.id }, () => {
                show(list => list.filter(item => item.id !== device.id));
                auth.notify('该设备已退出');
              });
            }
          }}>远程退出</button>}
        </li>;
      })}
    </ul>
  </section>;
}
