import { usePreferences, themeNames } from '../../preferences';
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  ChartPie,
  ChevronLeft,
  FileCheck2,
  FileText,
  HardDrive,
  Headphones,
  Heart,
  History,
  KeyRound,
  Laptop,
  LockKeyhole,
  Mail,
  MessageCircle,
  Mic,
  MonitorSmartphone,
  Moon,
  NotebookPen,
  PenLine,
  Repeat2,
  Search,
  Send,
  ShieldCheck,
  PanelsTopLeft,
  SwatchBook,
  Sun,
  Target,
  Eye,
  Volume2,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { formatYMDHM } from '../../utils/dateFormat';
import {
  Bell,
  Check,
  ChevronRight,
  Globe,
  HelpCircle,
  Info,
  Lock,
  Shield,
  Sliders,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { PhoneStatusBar } from '../shared/MobileLayout';

export type ServiceRoute =
  | { level: 'settings_hub' }
  | { level: 'account_security' }
  | { level: 'bind_phone' }
  | { level: 'change_password' }
  | { level: 'devices' }
  | { level: 'notifications' }
  | { level: 'dnd_schedule' }
  | { level: 'general_settings' }
  | { level: 'font_size' }
  | { level: 'storage_cache' }
  | { level: 'teaching_rules' }
  | { level: 'privacy' }
  | { level: 'permissions' }
  | { level: 'privacy_policy' }
  | { level: 'help_feedback' }
  | { level: 'faq_detail'; faqId: string }
  | { level: 'feedback_form' }
  | { level: 'about' }
  | { level: 'about_features' }
  | { level: 'about_changelog' }
  | { level: 'about_terms' };

export const STANDARD_GENERAL_SERVICE_ENTRIES: {
  key: ServiceRoute['level'];
  label: string;
  icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
}[] = [
  { key: 'account_security', label: '账号与安全', icon: Shield },
  { key: 'notifications', label: '消息通知', icon: Bell },
  { key: 'general_settings', label: '通用设置', icon: Sliders },
  { key: 'privacy', label: '隐私与权限', icon: Lock },
  { key: 'help_feedback', label: '帮助与反馈', icon: HelpCircle },
  { key: 'about', label: '关于铃后', icon: Info },
];

interface LoginDevice {
  id: string;
  name: string;
  detail: string;
  signOut: () => Promise<void>;
}

interface AfterBellSettingsViewsProps {
  desktopLayout?: (body: React.ReactNode, titles: Record<ServiceRoute['level'],string>, previous:()=>void) => React.ReactNode;
  role: 'teacher' | 'student';
  framed?: boolean;
  userName: string;
  userCode: string;
  codeLabel?: string;
  devices?: LoginDevice[];
  checkVersion?: () => Promise<string>;
  stack: ServiceRoute[];
  onPush: (next: ServiceRoute) => void;
  onPop: () => void;
  onSwitchRole?: () => void;
}

const FAQS_TEACHER = [
  {
    id: 'faq-t1',
    q: '如何导出班级平时成绩单？',
    a: '在「班级主页」打开「班级成员」，点击右上角「导出」。可选 CSV、Excel 或打印版 PDF，成绩单包含学号、课堂、作业、测试、考试与总评。',
  },
  {
    id: 'faq-t2',
    q: '随堂「快问」与学生端「快答」如何联动？',
    a: '在课堂「快问」输入问题并推送。学生可在「快答」提交多行文字。收到回答后，点击回答旁的加分按钮，即可给这位同学加分。',
  },
  {
    id: 'faq-t3',
    q: '课后巩固与我的资料出题有什么区别？',
    a: '「课后巩固」来自当堂的复盘或课件。「资料专题」可以从「我的资料」选择一份或多份文件出题。老师和学生都能看到作业来源。',
  },
  {
    id: 'faq-t4',
    q: 'AI 初审答卷后老师需要逐份重改吗？',
    a: '不需要。AI 初审后的客观题和清晰的主观题会归入「已批改」。答案有涂改或难以判断时，老师可在「待过目」逐份复核。',
  },
];

const FAQS_STUDENT = [
  {
    id: 'faq-s1',
    q: '错过老师数字口令签到怎么办？',
    a: '老师关闭口令后，在课堂中打开「签到」，点击「申请补签」。老师确认后，你就能看到补录的出勤记录。',
  },
  {
    id: 'faq-s2',
    q: '课堂抢答和自由快答会影响平时分吗？',
    a: '会。抢答获老师同意，或快答收到老师的加分后，你可以在「平时分与学情」查看记录。',
  },
  {
    id: 'faq-s3',
    q: '简答题怎么上传手写答案？',
    a: '打开简答题，在输入框下方点击拍照或相册。可以选择多张照片，也可以补充文字。提交后即可等待批阅。',
  },
  {
    id: 'faq-s4',
    q: '如何保存每节课的课堂核心要点？',
    a: '在课堂「小结」或「往期课堂小结」详情页，点击「收藏笔记」。复习时可以按课次查看收藏。',
  },
];

// Scope in-memory options to one identity. Only a masked number is retained.
const sessionPrefs = new Map<string, Record<string, unknown>>();
function useChoice<T>(account: string, name: string, initial: T) {
  const [value, setValue] = useState(() => (sessionPrefs.get(account)?.[name] ?? initial) as T);
  const save = (next: T) => {
    const options = sessionPrefs.get(account) ?? {};
    options[name] = next;
    sessionPrefs.set(account, options);
    setValue(next);
  };
  return [value, save] as const;
}

const currentRelease = '4.3.0';

// Only bundled, downloadable app assets are eligible for local cache management.
// Exclude course files, student answers, storage preferences and other origins.
async function readAssetCache(clear = false) {
  const base = new URL(import.meta.env.BASE_URL, document.baseURI);
  const folders = ['student-assets/', 'assets/'].map((x) => new URL(x, base).href);
  let count = 0;
  let bytes = 0;
  if (!('caches' in window)) return null;
  for (const name of await caches.keys()) {
    const bucket = await caches.open(name);
    for (const request of await bucket.keys()) {
      if (!folders.some((url) => request.url.startsWith(url))) continue;
      if (!/\.(png|webp|svg|jpg|jpeg|woff2)$/.test(new URL(request.url).pathname)) continue;
      if (clear && (await bucket.delete(request))) continue;
      const response = await bucket.match(request);
      if (!response) continue;
      count++;
      bytes += (await response.blob()).size;
    }
  }
  return { count, bytes };
}

type RowProps = {
  label: string;
  icon?: LucideIcon;
  value?: string;
  detail?: string;
  onClick?: () => void;
  children?: React.ReactNode;
};
function Row({ label, icon: Icon, value, detail, onClick, children }: RowProps) {
  const content = (
    <>
      {Icon && (
        <span className="acc-icon">
          <Icon size={19} strokeWidth={1.8} />
        </span>
      )}
      <span className="acc-row-copy">
        {label}
        {detail && <small>{detail}</small>}
      </span>
      {value && <span className="acc-value">{value}</span>}
      {children || (onClick && <ChevronRight className="acc-arrow" size={16} />)}
    </>
  );
  return onClick ? (
    <button type="button" className="acc-row" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="acc-row">{content}</div>
  );
}
function Option({
  checked,
  onChange,
  label,
  accessible,
  ...rest
}: RowProps & { checked: boolean; onChange: (v: boolean) => void; accessible?: string }) {
  return (
    <Row label={label} {...rest}>
      <button
        type="button"
        className="acc-toggle"
        role="switch"
        aria-checked={checked}
        aria-label={accessible || label}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </Row>
  );
}

function Pet({ pose }: { pose: 'moon' | 'headset' | 'mail' | 'medal' }) {
  return <span aria-hidden="true" className={'letter-pet pose-' + pose} />;
}

function Chapter({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <article className="acc-chapter">
      <span>
        <Icon size={20} strokeWidth={1.7} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </article>
  );
}

export const AfterBellSettingsViews: React.FC<AfterBellSettingsViewsProps> = ({
  desktopLayout,
  role,
  framed = false,
  userName,
  userCode,
  codeLabel,
  devices = [],
  checkVersion,
  stack,
  onPush,
  onPop,
  onSwitchRole,
}) => {
  const { theme, openTheme } = usePreferences();
  const account = JSON.stringify([role, userCode || userName]);
  const current = stack[stack.length - 1];

  const [phoneNumber, setPhoneNumber] = useChoice(account, 'phoneNumber', '未设置');
  const [phoneInput, setPhoneInput] = useState('');
  const [pwdOld, setPwdOld] = useState('');
  const [pwdNew, setPwdNew] = useState('');

  const [notifyMsg, setNotifyMsg] = useChoice(account, 'notifyMsg', true);
  const [notifyClass, setNotifyClass] = useChoice(account, 'notifyClass', true);
  const [notifyTask, setNotifyTask] = useChoice(account, 'notifyTask', true);
  const [dndEnabled, setDndEnabled] = useChoice(account, 'dndEnabled', true);
  const [dndRange, setDndRange] = useChoice(account, 'dndRange', '22:30 - 07:30');

  const [fontScale, setFontScale] = useChoice<'紧凑' | '标准' | '舒适'>(account, 'fontScale', '标准');
  const [eyeCare, setEyeCare] = useChoice(account, 'eyeCare', false);
  const [soundFeedback, setSoundFeedback] = useChoice(account, 'soundFeedback', true);
  const [cache, setCache] = useState<Awaited<ReturnType<typeof readAssetCache>>>();
  const [clearing, setClearing] = useState(false);
  const levelNow = current?.level;
  useEffect(()=>{
    if(levelNow!=='change_password'){setPwdNew('');setPwdOld('')}
    if(levelNow!=='bind_phone')setPhoneInput('');
  },[levelNow]);
  useEffect(() => {
    if (levelNow !== 'general_settings' && levelNow !== 'storage_cache') return;
    let active = true;
    readAssetCache()
      .then((info) => {
        if (active) setCache(info);
      })
      .catch(() => {
        if (active) setCache(null);
      });
    return () => {
      active = false;
    };
  }, [levelNow]);
  const cacheSize = cache ? (cache.bytes / 1024 / 1024).toFixed(1) : '—';

  const [autoAiPregrade, setAutoAiPregrade] = useChoice(account, 'autoAiPregrade', true);
  const [syncRegularScore, setSyncRegularScore] = useChoice(account, 'syncRegularScore', true);
  const [dailyGoalMin, setDailyGoalMin] = useChoice(account, 'dailyGoalMin', 30);
  const [wClass, setWClass] = useChoice(account, 'wClass', 20);
  const [wHw, setWHw] = useChoice(account, 'wHw', 35);
  const [wTest, setWTest] = useChoice(account, 'wTest', 20);
  const wExam = Math.max(0, 100 - wClass - wHw - wTest);

  const [syncAnalytics, setSyncAnalytics] = useChoice(account, 'syncAnalytics', true);
  const [camPerm, setCamPerm] = useChoice(account, 'camPerm', true);
  const [micPerm, setMicPerm] = useChoice(account, 'micPerm', true);

  const [fbCategory, setFbCategory] = useState<'功能建议' | '界面体验' | '异常反馈'>('功能建议');
  const [fbText, setFbText] = useState('');
  const [fbHistory, setFbHistory] = useChoice<{ id: string; cat: string; text: string; time: string }[]>(
    account,
    'fbHistory',
    [],
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  };

  const [signedOut, setSignedOut] = useState<string[]>([]);
  const otherDevices = devices.filter((d) => !signedOut.includes(d.id));
  const [query, setQuery] = useState('');
  const [useful, setUseful] = useChoice<string[]>(account, 'useful', []);
  if (!current) return null;

  const faqs = role === 'teacher' ? FAQS_TEACHER : FAQS_STUDENT;

  const titleMap: Record<ServiceRoute['level'], string> = {
    settings_hub: '设置',
    account_security: '账号与安全',
    bind_phone: '绑定手机',
    change_password: '修改登录密码',
    devices: '登录设备管理',
    notifications: '消息通知',
    dnd_schedule: '免打扰时段',
    general_settings: '通用设置',
    font_size: '字体大小',
    storage_cache: '存储空间',
    teaching_rules: role === 'teacher' ? '评分权重与助教规则' : '学习目标与偏好',
    privacy: '隐私与权限',
    permissions: '系统权限管理',
    privacy_policy: '隐私政策摘要',
    help_feedback: '帮助与反馈',
    faq_detail: '问题解答',
    feedback_form: '意见反馈',
    about: '关于铃后',
    about_features: '功能介绍',
    about_changelog: '版本更新日志',
    about_terms: '用户服务协议',
  };

  const teacher = role === 'teacher';
  const { level } = current;
  const jump = (dest: Exclude<ServiceRoute['level'], 'faq_detail'>) => () => onPush({ level: dest });
  const ruleName = titleMap.teaching_rules;
  const ruleInfo = teacher ? '作业 ' + wHw + '%' : '每日 ' + dailyGoalMin + ' 分钟';
  const identity = teacher ? '教师' : '学生';
  const connected = Number(camPerm) + Number(micPerm);
  const filtered = faqs.filter(({ q, a }) => (q + a).toLowerCase().includes(query.trim().toLowerCase()));
  const isNight = level === 'dnd_schedule';
  const weights = [
    { name: '课堂表现与出勤', val: wClass, update: setWClass, max: 40, shade: '#f6bc48' },
    { name: '课后作业', val: wHw, update: setWHw, max: 50, shade: '#78ade0' },
    { name: '随堂与章节测试', val: wTest, update: setWTest, max: 40, shade: '#ed9372' },
    { name: '阶段综合考试', val: wExam, update: null, max: 100, shade: '#8191a3' },
  ];
  const switchEntry = onSwitchRole && (
    <Row icon={Repeat2} label={teacher ? '切换至学生端' : '切换至教师端'} onClick={onSwitchRole} />
  );
  const readingSize = fontScale === '紧凑' ? 14 : fontScale === '舒适' ? 18 : 16;
  function content() {
    switch (level) {
      case 'settings_hub':
        return (
          <>
            <button type="button" onClick={jump('account_security')} className="acc-identity">
              <ShieldCheck size={26} />
              <div>
                <span>
                  {userName} · {identity}
                </span>
                <strong>账号与安全</strong>
                <small>{phoneNumber}</small>
              </div>
              <ChevronRight size={19} />
            </button>
            {switchEntry && <div className="acc-group">{switchEntry}</div>}
            <h2>使用偏好</h2>
            <section className="acc-group">
              <Row icon={SwatchBook} label="个性化" value={themeNames[theme]} onClick={openTheme} />
              <Row
                icon={Bell}
                label="消息通知"
                value={notifyMsg ? '已开启' : '已关闭'}
                onClick={jump('notifications')}
              />
              <Row icon={Sliders} label="通用设置" value={fontScale} onClick={jump('general_settings')} />
              <Row
                icon={teacher ? ChartPie : Target}
                label={ruleName}
                value={ruleInfo}
                onClick={jump('teaching_rules')}
              />
              <Row icon={Lock} label="隐私与权限" onClick={jump('privacy')} />
            </section>
            <h2>支持</h2>
            <section className="acc-group">
              <Row icon={Headphones} label="帮助与反馈" onClick={jump('help_feedback')} />
              <Row icon={Info} label="关于铃后" value={'v' + currentRelease} onClick={jump('about')} />
            </section>
          </>
        );
      case 'account_security':
        return (
          <>
            <section className="acc-pass">
              <div>
                <UserCheck size={18} /> {identity}
              </div>
              <strong>{userName}</strong>
              {userCode && (
                <span>
                  {codeLabel || (teacher ? '工号' : '学号')}　{userCode}
                </span>
              )}
              <Pet pose="medal" />
            </section>
            <h2>登录方式</h2>
            <section className="acc-group">
              <Row icon={Smartphone} label="绑定手机" value={phoneNumber} onClick={jump('bind_phone')} />
              <Row icon={KeyRound} label="修改登录密码" onClick={jump('change_password')} />
            </section>
            <h2>登录管理</h2>
            <section className="acc-group">
              <Row
                icon={MonitorSmartphone}
                label="登录设备管理"
                value={otherDevices.length ? otherDevices.length + 1 + ' 台设备' : '本机'}
                onClick={jump('devices')}
              />
              {switchEntry}
            </section>
          </>
        );
      case 'bind_phone':
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const digits = phoneInput.replace(/\D/g, '');
              if (digits.length !== 11) {
                showToast('请输入 11 位手机号');
                return;
              }
              setPhoneNumber(digits.slice(0, 3) + '****' + digits.slice(-4));
              setPhoneInput('');
              showToast('本次会话已保存手机号掩码');
              onPop();
            }}
          >
            <section className="acc-form-heading">
              <Smartphone size={28} />
              <div>
                本次会话 · 手机号<strong>{phoneNumber}</strong>
              </div>
            </section>
            <label className="acc-field">
              手机号
              <span>
                <b>+86</b>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={11}
                  value={phoneInput}
                  placeholder="输入 11 位手机号码"
                  onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                />
              </span>
            </label>
            <button className="acc-cta">保存到本次会话</button>
          </form>
        );
      case 'change_password':
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pwdOld) {
                showToast('请输入当前密码');
                return;
              }
              if (pwdNew.length < 6) {
                showToast('新密码至少需要 6 位字符');
                return;
              }
              setPwdOld('');
              setPwdNew('');
              showToast('格式校验通过，未连接账号服务');
            }}
          >
            <section className="acc-form-heading">
              <LockKeyhole size={28} />
              <div>
                当前账号<strong>{userName}</strong>仅校验格式，请勿输入真实密码
              </div>
            </section>
            <label className="acc-field">
              当前密码
              <span>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="输入当前密码"
                  value={pwdOld}
                  onChange={(e) => setPwdOld(e.target.value)}
                />
              </span>
            </label>
            <label className="acc-field">
              新密码
              <span>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="至少 6 位字符"
                  value={pwdNew}
                  onChange={(e) => setPwdNew(e.target.value)}
                />
              </span>
            </label>
            <button className="acc-cta">校验新密码格式</button>
          </form>
        );
      case 'devices':
        return (
          <>
            <section className="acc-device">
              <div className="acc-device-icon">
                <Smartphone size={44} strokeWidth={1.5} />
              </div>
              <h3>当前设备</h3>
              <span>
                <Wifi size={15} /> 本机 · 当前会话
              </span>
            </section>
            <h2>其他设备</h2>
            {otherDevices.length > 0 ? (
              <section className="acc-group">
                {otherDevices.map((device) => (
                  <Row key={device.id} icon={Laptop} label={device.name} detail={device.detail}>
                    <button
                      type="button"
                      className="acc-logout"
                      onClick={async () => {
                        try {
                          await device.signOut();
                          setSignedOut((ids) => [...ids, device.id]);
                          showToast('已下线该设备会话');
                        } catch {
                          showToast('设备下线失败，请重试');
                        }
                      }}
                    >
                      下线
                    </button>
                  </Row>
                ))}
              </section>
            ) : (
              <p className="acc-empty">暂无其他设备信息</p>
            )}
          </>
        );
      case 'notifications':
        return (
          <>
            <section className={'acc-sleep' + (dndEnabled ? '' : ' off')}>
              <Pet pose="moon" />
              <div>夜间免打扰</div>
              <button type="button" onClick={jump('dnd_schedule')} aria-label={'免打扰时段 ' + dndRange}>
                <strong>{dndRange.split('（')[0].replace(' - ', ' – ')}</strong>
                <span>
                  免打扰时段
                  <ChevronRight size={15} />
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-label="夜间免打扰"
                className="acc-toggle"
                aria-checked={dndEnabled}
                onClick={() => setDndEnabled(!dndEnabled)}
              >
                <span />
              </button>
            </section>
            <h2>接收提醒</h2>
            <section className="acc-group">
              <Option icon={MessageCircle} label="接收新消息通知" checked={notifyMsg} onChange={setNotifyMsg} />
              <Option
                icon={Bell}
                label={teacher ? '学生抢答与快答提醒' : '课堂签到与快答提醒'}
                checked={notifyClass}
                accessible="课堂提醒"
                onChange={setNotifyClass}
              />
              <Option
                icon={FileCheck2}
                label={teacher ? '待过目答卷汇总提醒' : '作业与测验截止提醒'}
                checked={notifyTask}
                accessible="作业提醒"
                onChange={setNotifyTask}
              />
            </section>
          </>
        );
      case 'dnd_schedule':
        return (
          <>
            <section className="acc-horizon">
              <div>
                <Moon size={21} />
                <strong>{dndRange.includes('全天') ? '全天' : dndRange.split(' - ')[0]}</strong>
              </div>
              <Pet pose="moon" />
              <div>
                <Sun size={23} />
                <strong>{dndRange.includes('全天') ? '静音' : dndRange.split(' - ')[1]}</strong>
              </div>
            </section>
            <h2>选择时段</h2>
            <section className="acc-group">
              {['22:00 - 07:00', '22:30 - 07:30', '23:00 - 08:00', '全天静音（仅保留课堂）'].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className="acc-row acc-slot"
                  aria-pressed={dndRange === opt}
                  onClick={() => {
                    setDndRange(opt);
                    showToast('免打扰已设为 ' + opt);
                    onPop();
                  }}
                >
                  {opt}
                  <span>{dndRange === opt && <Check size={16} strokeWidth={2.6} />}</span>
                </button>
              ))}
            </section>
          </>
        );
      case 'general_settings':
        return (
          <>
            <button className="acc-type-preview" onClick={jump('font_size')}>
              <span className="acc-specimen" style={{ fontSize: readingSize * 2.2 }}>
                字 Aa
              </span>
              <span>
                字体大小<small>{fontScale}</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <section className="acc-group">
              <Option icon={Eye} label="护眼阅读模式" checked={eyeCare} onChange={setEyeCare} />
              <Option
                icon={Volume2}
                label="交互提示音与轻触反馈"
                checked={soundFeedback}
                onChange={setSoundFeedback}
                accessible="声音与反馈"
              />
              <Row icon={Globe} label="界面语言" value="简体中文" />
            </section>
            <h2>{teacher ? '教学偏好' : '学习偏好'}</h2>
            <section className="acc-group">
              <Row
                icon={teacher ? ChartPie : Target}
                label={ruleName}
                value={ruleInfo}
                onClick={jump('teaching_rules')}
              />
              <Row
                icon={HardDrive}
                label="存储空间与缓存"
                value={cache ? cacheSize + ' MB' : undefined}
                onClick={jump('storage_cache')}
              />
            </section>
          </>
        );
      case 'font_size':
        return (
          <>
            <article className="acc-read">
              <span>阅读预览</span>
              <h3 style={{ fontSize: readingSize * 1.46 }}>记承天寺夜游</h3>
              <p style={{ fontSize: readingSize }}>
                庭下如积水空明，水中藻、荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人者耳。
              </p>
              <footer>苏轼　·　宋</footer>
            </article>
            <h2>字号</h2>
            <section className="acc-pills acc-fonts">
              {(['紧凑', '标准', '舒适'] as const).map((size, i) => (
                <button
                  type="button"
                  key={size}
                  aria-pressed={fontScale === size}
                  onClick={() => {
                    setFontScale(size);
                    showToast('字号已切换为「' + size + '」');
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: 17 + 5 * i }}>
                    Aa
                  </span>
                  {size}
                </button>
              ))}
            </section>
          </>
        );
      case 'storage_cache':
        return (
          <>
            <section className="acc-storage">
              <div className="acc-donut" style={{ background: 'var(--line, #e7e8ec)' }}>
                <div>
                  <small>界面缓存</small>
                  <strong>{cacheSize}</strong>MB
                </div>
              </div>
            </section>
            <section className="acc-group">
              <Row
                label="图片与字体"
                value={cache ? cache.count + ' 项' : cache === null ? '无法读取' : '正在统计'}
                icon={HardDrive}
              />
            </section>
            <button
              type="button"
              className="acc-cta"
              disabled={clearing || cache == null}
              onClick={async () => {
                if (!cache?.count) {
                  showToast('暂无可清理的缓存');
                  return;
                }
                setClearing(true);
                try {
                  const rest = await readAssetCache(true);
                  setCache(rest);
                  showToast(rest ? '已清理 ' + (cache.count - rest.count) + ' 项界面缓存' : '无法读取缓存');
                } catch {
                  showToast('未能清理缓存');
                } finally {
                  setClearing(false);
                }
              }}
            >
              <Trash2 size={17} /> {clearing ? '清理中' : '一键清理缓存'}
            </button>
          </>
        );
      case 'teaching_rules':
        return teacher ? (
          <>
            <section className="acc-grades">
              <h3>
                平时总评权重<span>合计 100%</span>
              </h3>
              <div className="acc-mix" aria-hidden="true">
                {weights.map((x) => (
                  <i key={x.name} style={{ background: x.shade, flexGrow: x.val }} />
                ))}
              </div>
              {weights.map((x) => (
                <label key={x.name} className="acc-rule">
                  <div>
                    <i style={{ background: x.shade }} />
                    {x.name}
                    {!x.update && <small>自动补齐</small>}
                    <b>{x.val}%</b>
                  </div>
                  {x.update && (
                    <input
                      type="range"
                      aria-label={x.name}
                      min={10}
                      max={x.max}
                      step={5}
                      value={x.val}
                      style={
                        {
                          '--acc-fill': x.shade,
                          '--acc-pct': ((x.val - 10) / (x.max - 10)) * 100 + '%',
                        } as React.CSSProperties
                      }
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (next > x.val + wExam) showToast('其余项目已占 ' + (100 - wExam - x.val) + '%');
                        x.update?.(Math.min(next, x.val + wExam));
                      }}
                    />
                  )}
                </label>
              ))}
            </section>
            <small>此处仅预览权重，成绩与导出沿用课程规则。</small>
            <h2>助教规则</h2>
            <section className="acc-group">
              <Option
                label="简答与拍照作业 AI 先行初审"
                checked={autoAiPregrade}
                onChange={setAutoAiPregrade}
                accessible="AI 初审"
              />
              <Option
                label="课堂互动加分同步至成绩单"
                checked={syncRegularScore}
                onChange={setSyncRegularScore}
                accessible="同步成绩单"
              />
            </section>
          </>
        ) : (
          <>
            <section className="acc-goal">
              <h3>每日自习专注目标</h3>
              <div className="acc-dial" style={{ '--acc-arc': dailyGoalMin * 6 + 'deg' } as React.CSSProperties}>
                <div>
                  <Pet pose="medal" />
                  <strong>{dailyGoalMin}</strong> 分钟
                </div>
              </div>
            </section>
            <section className="acc-pills">
              {[15, 30, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={dailyGoalMin === m}
                  onClick={() => setDailyGoalMin(m)}
                >
                  {m} 分
                </button>
              ))}
            </section>
          </>
        );
      case 'privacy':
        return (
          <>
            <button className="acc-privacy" onClick={jump('permissions')}>
              <div>
                <div className="acc-perms">
                  <span data-on={camPerm}>
                    <Camera size={24} />
                  </span>
                  <span data-on={micPerm}>
                    <Mic size={24} />
                  </span>
                </div>
                <small>已开启 {connected} / 2</small>
              </div>
              <div>
                系统权限管理
                <ChevronRight size={20} />
              </div>
            </button>
            <h2>学情与数据</h2>
            <section className="acc-group">
              <Option
                icon={ChartPie}
                label="课堂学情实时同步"
                accessible="学情同步"
                checked={syncAnalytics}
                onChange={setSyncAnalytics}
              />
              <Row icon={ShieldCheck} label="隐私政策摘要" onClick={jump('privacy_policy')} />
            </section>
          </>
        );
      case 'permissions':
        return (
          <>
            <section className="acc-group acc-grants">
              <Option
                icon={Camera}
                label="相机与相册"
                detail="简答题拍照作答、板书扫描"
                accessible="相机权限"
                checked={camPerm}
                onChange={setCamPerm}
              />
              <Option
                icon={Mic}
                label="麦克风"
                detail="语音提问、课堂复盘速记"
                accessible="麦克风权限"
                checked={micPerm}
                onChange={setMicPerm}
              />
            </section>
            <button className="acc-link" onClick={jump('privacy_policy')}>
              隐私政策摘要 <ArrowUpRight size={15} />
            </button>
          </>
        );
      case 'privacy_policy':
        return (
          <>
            <div className="acc-prose-title">
              <ShieldCheck size={27} />
              <h3>铃后隐私保护承诺</h3>
            </div>
            <Chapter title="班级范围" icon={Users}>
              课程资料、学生答卷与课堂互动记录仅用于本课程教学，访问权限限定在已获授权的班级内。
            </Chapter>
            <Chapter title="手写作答" icon={Camera}>
              手写答案图片仅用于本次批阅与个人错题回顾，不会对外公开展示或用于第三方商业用途。
            </Chapter>
            <Chapter title="本地数据" icon={HardDrive}>
              在「通用设置」清理缓存，在「账号与安全」管理已登录的设备。
            </Chapter>
            <section className="acc-group">
              <Row label="存储空间" onClick={jump('storage_cache')} />
              <Row label="登录设备管理" onClick={jump('devices')} />
            </section>
          </>
        );
      case 'help_feedback':
        return (
          <>
            <section className="acc-help">
              <Pet pose="headset" />
              <strong>想了解什么？</strong>
              <label>
                <Search size={17} />
                <input
                  type="search"
                  placeholder="搜索常见问题"
                  aria-label="搜索常见问题"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </section>
            <h2>{query ? '搜索结果' : '常见问题'}</h2>
            <section className="acc-group acc-faq">
              {filtered.map(({ id, q }) => (
                <Row key={id} label={q} onClick={() => onPush({ level: 'faq_detail', faqId: id })} />
              ))}
              {filtered.length === 0 && <p className="acc-empty">没找到相关解答</p>}
            </section>
            <button type="button" className="acc-write" onClick={jump('feedback_form')}>
              <Mail size={20} /> 提交意见反馈
              {fbHistory.length > 0 && <small>已记录 {fbHistory.length} 条</small>}
              <ArrowUpRight size={17} />
            </button>
          </>
        );
      case 'faq_detail': {
        const faq = faqs.find((item) => current.level === 'faq_detail' && item.id === current.faqId) || faqs[0];
        return (
          <>
            <section className="acc-answer">
              <div>
                <HelpCircle size={17} /> {identity}端 · 常见问题
              </div>
              <h3>{faq.q}</h3>
              <p>{faq.a}</p>
            </section>
            <h2>这条解答有帮助吗？</h2>
            <section className="acc-pills">
              <button
                type="button"
                aria-pressed={useful.includes(faq.id)}
                onClick={() => {
                  setUseful([...new Set([...useful, faq.id])]);
                  showToast('感谢认可');
                }}
              >
                <Heart size={17} />
                有帮助
              </button>
              <button type="button" onClick={jump('feedback_form')}>
                <PenLine size={17} />
                去反馈
              </button>
            </section>
          </>
        );
      }
      case 'feedback_form':
        return (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = fbText.trim();
                if (!clean) {
                  showToast('请先输入反馈内容');
                  return;
                }
                setFbHistory([
                  { id: 'fb-' + Date.now(), cat: fbCategory, text: clean, time: formatYMDHM() },
                  ...fbHistory,
                ]);
                setFbText('');
                showToast('反馈已保存在本次会话');
              }}
            >
              <section className="acc-pills">
                {(['功能建议', '界面体验', '异常反馈'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={fbCategory === cat}
                    onClick={() => setFbCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </section>
              <label className="acc-post">
                <textarea
                  rows={6}
                  aria-label="反馈内容"
                  value={fbText}
                  onChange={(e) => setFbText(e.target.value)}
                  placeholder={
                    fbCategory === '异常反馈'
                      ? '在哪一步遇到了问题？'
                      : fbCategory === '界面体验'
                        ? '哪一页用起来不顺手？'
                        : '希望铃后多做些什么？'
                  }
                />
                <span>{fbText.trim().length} 字</span>
                <Pet pose="mail" />
              </label>
              <button className="acc-cta">
                <Send size={17} />
                提交反馈
              </button>
            </form>
            {fbHistory.length > 0 && (
              <>
                <h2>本次会话记录</h2>
                {fbHistory.map((fb) => (
                  <article className="acc-letter" key={fb.id}>
                    <strong>
                      {fb.cat}
                      <time>{fb.time}</time>
                    </strong>
                    <p>{fb.text}</p>
                  </article>
                ))}
              </>
            )}
          </>
        );
      case 'about':
        return (
          <>
            <div className="acc-about">
              <Pet pose="mail" />
              <strong>铃后</strong>
              <div>AFTERBELL</div>
              <small>Version {currentRelease}</small>
            </div>
            <section className="acc-group">
              <Row icon={PanelsTopLeft} label="功能介绍" onClick={jump('about_features')} />
              <Row icon={History} label="版本更新日志" onClick={jump('about_changelog')} />
              <Row icon={FileText} label="用户服务协议" onClick={jump('about_terms')} />
              <Row
                icon={ArrowUpRight}
                label="检查新版本"
                value={'v' + currentRelease}
                onClick={async () => {
                  if (!checkVersion) {
                    showToast('当前版本 v' + currentRelease + '，暂未连接更新服务');
                    return;
                  }
                  try {
                    showToast(await checkVersion());
                  } catch {
                    showToast('版本检查失败，请稍后重试');
                  }
                }}
              />
            </section>
          </>
        );
      case 'about_features':
        return (
          <>
            <div className="acc-prose-title">
              <PanelsTopLeft size={27} />
              <h3>一堂课的前后</h3>
            </div>
            <Chapter icon={BookOpen} title="课前 · 备好资料">
              老师整理课件与讲义，同学们从课程书架预习。小铃会用提问引导思考。
            </Chapter>
            <Chapter icon={MessageCircle} title="课中 · 自由交流">
              口令签到、抢答加分与开放式快答，让 35 人到百人以上的大班也能逐个回应。
            </Chapter>
            <Chapter icon={NotebookPen} title="课后 · 温故知新">
              回顾课堂小结，完成巩固练习。老师可查看 AI 初审结果、复核答卷和导出四项平时成绩。
            </Chapter>
          </>
        );
      case 'about_changelog':
        return (
          <>
            <div className="acc-timeline">
              {[
                [
                  currentRelease,
                  '2026.12',
                  '晴日与光序',
                  '移动端界面与消息室焕新',
                  '课堂支持开放式快问快答',
                  '教师资料新增七类分组',
                  '多课型复盘档案',
                ],
                [
                  '4.2.0',
                  '2026.11',
                  '作业与成绩',
                  '支持四项平时成绩核算',
                  '导出 Excel 与 PDF 成绩单',
                  '课后巩固与资料专题分开出题',
                ],
              ].map(([version, date, title, ...features]) => (
                <article key={version}>
                  <strong>
                    v{version}
                    <time>{date}</time>
                  </strong>
                  <h3>{title}</h3>
                  <ul>
                    {features.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </>
        );
      case 'about_terms':
        return (
          <>
            <div className="acc-prose-title">
              <FileText size={27} />
              <h3>用户服务协议摘要</h3>
            </div>
            <Chapter icon={Users} title="服务范围">
              铃后为高校授课教师与在籍学生提供课堂协同和学习辅助功能。
            </Chapter>
            <Chapter icon={FileCheck2} title="资料与授权">
              教师对上传的原创课件与试题享有完整知识产权。学生仅限在授权班级内学习使用。
            </Chapter>
          </>
        );
    }
  }
  if(desktopLayout) return desktopLayout(
    <div className={'acc-root' + (eyeCare ? ' acc-warm' : '')}>
      <main key={level}>{content()}</main>
      {toast&&<div className="acc-toast" role="status">{toast}</div>}
    </div>,titleMap,onPop);
  return (
    <div className={'acc-root' + (isNight ? ' acc-night' : '') + (eyeCare ? ' acc-warm' : '')}>
      {framed && <PhoneStatusBar tone="dark" />}
      <header>
        <button
          type="button"
          aria-label="返回上一页"
          onClick={() => {
            if (level === 'change_password') {
              setPwdNew('');
              setPwdOld('');
            }
            if (level === 'bind_phone') setPhoneInput('');
            onPop();
          }}
        >
          <ChevronLeft size={23} strokeWidth={2} />
        </button>
        <h1>{titleMap[level]}</h1>
      </header>
      <main className="no-scrollbar" key={level}>
        {content()}
      </main>
      {toast && (
        <div className="acc-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};
