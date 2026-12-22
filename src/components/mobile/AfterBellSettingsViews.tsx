import React, { useState } from 'react';
import { formatYMDHM } from '../../utils/dateFormat';
import {
  ArrowLeft,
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

interface AfterBellSettingsViewsProps {
  role: 'teacher' | 'student';
  framed?: boolean;
  userName: string;
  userCode: string;
  stack: ServiceRoute[];
  onPush: (next: ServiceRoute) => void;
  onPop: () => void;
  onSwitchRole?: () => void;
  onBackToLanding?: () => void;
}

const FAQS_TEACHER = [
  {
    id: 'faq-t1',
    q: '如何导出班级平时成绩单（Excel / PDF）？',
    a: '进入「班级主页 → 班级成员」点击右上角「导出」，即可按当前所选班级一键导出包含学号、课堂、作业、测试、考试与综合总评的 CSV/Excel 表格或打印版 PDF 成绩单。',
  },
  {
    id: 'faq-t2',
    q: '随堂「快问」与学生端「快答」如何联动？',
    a: '教师在实时课堂「快问」页输入开放式问题并推送后，学生手机端「快答」页立即收到问题并可自由输入多行推导文字提交；教师端实时滚动呈现完整作答，并支持在任意回答卡片右上角一键 +1 加分。',
  },
  {
    id: 'faq-t3',
    q: '课后巩固与我的资料出题有什么区别？',
    a: '「课后巩固」关联具体授课节次，由课堂复盘薄弱点或当堂课件直接生成；「资料专题」由「我的资料」多选一份或多份文件合并出题。双端任务列表均自动区分来源。',
  },
  {
    id: 'faq-t4',
    q: 'AI 初审答卷后老师需要逐份重改吗？',
    a: '不需要。客观题与清晰主观题由 AI 自动完成初审并汇总至「已批改」；仅当手写拍照存在涂改或推导置信度不足时，系统才归入「待过目」队列交由老师复核核分。',
  },
];

const FAQS_STUDENT = [
  {
    id: 'faq-s1',
    q: '错过老师数字口令签到怎么办？',
    a: '当老师关闭实时签到口令后，进入实时课堂「签到」页点击「申请补签」，老师讲台签到列表会立即出现你的补签申请并一键确认补录出勤。',
  },
  {
    id: 'faq-s2',
    q: '课堂抢答和自由快答会影响平时分吗？',
    a: '会的。在实时课堂「互动」页发起抢答并获老师同意作答，或提交优质「快答」内容获老师点赞加分（+1/+2/+3），都会实时累加至你的「平时分与学情」档案。',
  },
  {
    id: 'faq-s3',
    q: '简答题怎么提交手写推导过程？',
    a: '进入作业作答页切换到简答题时，既可以直接输入文字推导，也可以点击下方拍照/相册上传区域添加多张手写草稿照片，提交后等待老师与 AI 批阅反馈。',
  },
  {
    id: 'faq-s4',
    q: '如何保存每节课的课堂核心要点？',
    a: '无论在实时课堂「小结」页，还是在首页/我的「往期课堂小结」详情页，轻点「收藏笔记」即可归档至个人已收藏小结列表，考前随时按课次回顾。',
  },
];

const Toggle: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-label={label}
    aria-checked={checked}
    onClick={onChange}
    className={`w-[44px] h-[26px] rounded-full p-[2px] transition-colors cursor-pointer shrink-0 ${
      checked ? 'bg-[#6355D8]' : 'bg-[#DFDEE6]'
    }`}
  >
    <span
      className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
        checked ? 'translate-x-[18px]' : 'translate-x-0'
      }`}
    />
  </button>
);

const RowButton: React.FC<{
  label: string;
  value?: string;
  danger?: boolean;
  onClick?: () => void;
}> = ({ label, value, danger, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FAFAFC] transition-colors cursor-pointer"
  >
    <span className={`text-[14.5px] ${danger ? 'text-[#D94E4E]' : 'text-[#181722]'}`}>{label}</span>
    <span className="flex items-center gap-1.5 min-w-0">
      {value && <span className="text-[13px] text-[#8E8B9D] truncate max-w-[170px] tabular-nums">{value}</span>}
      <ChevronRight size={15.5} className="text-[#B8B5C4] shrink-0" />
    </span>
  </button>
);

export const AfterBellSettingsViews: React.FC<AfterBellSettingsViewsProps> = ({
  role,
  framed = false,
  userName,
  userCode,
  stack,
  onPush,
  onPop,
  onSwitchRole,
  onBackToLanding,
}) => {
  const current = stack[stack.length - 1];

  // Interactive realistic settings states
  const [phoneNumber, setPhoneNumber] = useState('138****6492');
  const [phoneInput, setPhoneInput] = useState('');
  const [pwdOld, setPwdOld] = useState('');
  const [pwdNew, setPwdNew] = useState('');

  const [notifyMsg, setNotifyMsg] = useState(true);
  const [notifyClass, setNotifyClass] = useState(true);
  const [notifyTask, setNotifyTask] = useState(true);
  const [dndEnabled, setDndEnabled] = useState(true);
  const [dndRange, setDndRange] = useState('22:30 - 07:30');

  const [fontScale, setFontScale] = useState<'紧凑' | '标准' | '舒适'>('标准');
  const [eyeCare, setEyeCare] = useState(false);
  const [soundFeedback, setSoundFeedback] = useState(true);
  const [cacheMb, setCacheMb] = useState(24.6);

  const [autoAiPregrade, setAutoAiPregrade] = useState(true);
  const [syncRegularScore, setSyncRegularScore] = useState(true);
  const [dailyGoalMin, setDailyGoalMin] = useState(30);
  const [wClass, setWClass] = useState(20);
  const [wHw, setWHw] = useState(35);
  const [wTest, setWTest] = useState(20);
  const wExam = Math.max(0, 100 - wClass - wHw - wTest);

  const [syncAnalytics, setSyncAnalytics] = useState(true);
  const [camPerm, setCamPerm] = useState(true);
  const [micPerm, setMicPerm] = useState(true);

  const [fbCategory, setFbCategory] = useState<'功能建议' | '界面体验' | '异常反馈'>('功能建议');
  const [fbText, setFbText] = useState('');
  const [fbHistory, setFbHistory] = useState<{ id: string; cat: string; text: string; time: string }[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  };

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

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F6F6F9] relative">
      {framed && <PhoneStatusBar tone="dark" />}

      {toast && (
        <div className="fixed top-14 inset-x-8 z-50 mx-auto max-w-[280px] rounded-full bg-[#181722] text-white px-4 py-2 text-[12.5px] text-center shadow-lg">
          {toast}
        </div>
      )}

      {/* 顶部纯净导航栏 */}
      <header className="px-4 py-2.5 bg-white border-b border-[#EFEFF4] flex items-center justify-between shrink-0">
        <button
          type="button"
          aria-label="返回上一页"
          onClick={onPop}
          className="w-9 h-9 -ml-1 rounded-full flex items-center justify-center text-[#181722] active:bg-[#F3F2F7] cursor-pointer"
        >
          <ArrowLeft size={19} strokeWidth={1.9} />
        </button>
        <h1 className="text-[16px] font-semibold text-[#181722]">{titleMap[current.level]}</h1>
        <span className="w-9" />
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 space-y-3.5 pb-10">
        {/* ==================== L2: 设置总览 ==================== */}
        {current.level === 'settings_hub' && (
          <>
            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="账号与安全" value={phoneNumber} onClick={() => onPush({ level: 'account_security' })} />
              {onSwitchRole && (
                <RowButton
                  label={role === 'teacher' ? '切换至学生端' : '切换至教师端'}
                  value={role === 'teacher' ? '当前：教师端' : '当前：学生端'}
                  onClick={onSwitchRole}
                />
              )}
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="消息通知" value={notifyMsg ? '已开启' : '已关闭'} onClick={() => onPush({ level: 'notifications' })} />
              <RowButton label="通用设置" value={fontScale} onClick={() => onPush({ level: 'general_settings' })} />
              <RowButton label="隐私与权限" onClick={() => onPush({ level: 'privacy' })} />
              <RowButton
                label={role === 'teacher' ? '评分权重与助教规则' : '学习目标与偏好'}
                value={role === 'teacher' ? `作业 ${wHw}%` : `每日 ${dailyGoalMin} 分钟`}
                onClick={() => onPush({ level: 'teaching_rules' })}
              />
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="帮助与反馈" onClick={() => onPush({ level: 'help_feedback' })} />
              <RowButton label="关于铃后" value="v4.3.0" onClick={() => onPush({ level: 'about' })} />
            </section>

            {onBackToLanding && (
              <section className="rounded-[16px] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={onBackToLanding}
                  className="w-full py-3.5 text-center text-[14.5px] text-[#5B4CD1] font-medium active:bg-[#FAFAFC] cursor-pointer"
                >
                  返回铃后产品官网
                </button>
              </section>
            )}
          </>
        )}

        {/* ==================== L2: 账号与安全 ==================== */}
        {current.level === 'account_security' && (
          <>
            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">姓名</span>
                <span className="text-[13.5px] text-[#7D7A8E]">{userName}</span>
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">{role === 'teacher' ? '认证工号' : '认证学号'}</span>
                <span className="text-[13.5px] text-[#7D7A8E] tabular-nums inline-flex items-center gap-1.5">
                  <UserCheck size={14} className="text-[#3C8D70]" />
                  {userCode}
                </span>
              </div>
              <RowButton label="绑定手机" value={phoneNumber} onClick={() => onPush({ level: 'bind_phone' })} />
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="修改登录密码" onClick={() => onPush({ level: 'change_password' })} />
              <RowButton label="登录设备管理" value="2 台设备" onClick={() => onPush({ level: 'devices' })} />
            </section>

            {onSwitchRole && (
              <section className="rounded-[16px] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={onSwitchRole}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-[#FAFAFC] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[14.5px] text-[#5B4CD1] font-medium">
                    <Users size={16} />
                    <span>{role === 'teacher' ? '切换为学生端体验' : '切换为教师端体验'}</span>
                  </span>
                  <ChevronRight size={15.5} className="text-[#B8B5C4]" />
                </button>
              </section>
            )}
          </>
        )}

        {/* ==================== L3: 绑定手机 ==================== */}
        {current.level === 'bind_phone' && (
          <section className="rounded-[16px] bg-white p-4 space-y-4">
            <div>
              <div className="text-[12.5px] text-[#8E8B9E]">当前绑定手机号</div>
              <div className="text-[18px] font-semibold text-[#181722] mt-1 tabular-nums">{phoneNumber}</div>
            </div>
            <div className="space-y-2">
              <label className="text-[12.5px] text-[#6E6B7E]">更换新手机号</label>
              <input
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="输入 11 位手机号码"
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F6F6F9] text-[14px] text-[#181722] outline-none focus:ring-1 focus:ring-[#6355D8]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const digits = phoneInput.replace(/\D/g, '');
                if (digits.length < 7) {
                  showToast('请输入有效手机号');
                  return;
                }
                setPhoneNumber(`${digits.slice(0, 3)}****${digits.slice(-4)}`);
                setPhoneInput('');
                showToast('手机号已更新');
                onPop();
              }}
              className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
            >
              确认更换
            </button>
          </section>
        )}

        {/* ==================== L3: 修改登录密码 ==================== */}
        {current.level === 'change_password' && (
          <section className="rounded-[16px] bg-white p-4 space-y-3.5">
            <input
              type="password"
              value={pwdOld}
              onChange={(e) => setPwdOld(e.target.value)}
              placeholder="输入当前密码"
              className="w-full h-11 px-3.5 rounded-[12px] bg-[#F6F6F9] text-[14px] text-[#181722] outline-none focus:ring-1 focus:ring-[#6355D8]"
            />
            <input
              type="password"
              value={pwdNew}
              onChange={(e) => setPwdNew(e.target.value)}
              placeholder="输入 8 位以上新密码"
              className="w-full h-11 px-3.5 rounded-[12px] bg-[#F6F6F9] text-[14px] text-[#181722] outline-none focus:ring-1 focus:ring-[#6355D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (pwdNew.length < 6) {
                  showToast('新密码至少需要 6 位字符');
                  return;
                }
                setPwdOld('');
                setPwdNew('');
                showToast('登录密码已更新');
                onPop();
              }}
              className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
            >
              保存新密码
            </button>
          </section>
        )}

        {/* ==================== L3: 登录设备管理 ==================== */}
        {current.level === 'devices' && (
          <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
            {[
              { name: 'iPhone 16 Pro · 本机', meta: '当前在线 · 北京', current: true },
              { name: 'Windows Web 浏览器 · 教研室', meta: '2026-12-19 19:42 登录', current: false },
            ].map((dev) => (
              <div key={dev.name} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[10px] bg-[#F5F4F9] flex items-center justify-center text-[#4B485C] shrink-0">
                    <Smartphone size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[#181722] truncate">{dev.name}</div>
                    <div className="text-[12px] text-[#8E8B9E] mt-0.5">{dev.meta}</div>
                  </div>
                </div>
                {dev.current ? (
                  <span className="text-[12px] text-[#3C8D70] shrink-0">当前</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => showToast('已下线该设备会话')}
                    className="text-[12.5px] text-[#D94E4E] shrink-0 cursor-pointer"
                  >
                    下线
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {/* ==================== L2: 消息通知 ==================== */}
        {current.level === 'notifications' && (
          <>
            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">接收新消息通知</span>
                <Toggle checked={notifyMsg} onChange={() => setNotifyMsg((v) => !v)} label="接收新消息通知" />
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">
                  {role === 'teacher' ? '学生抢答与快答提醒' : '课堂签到与快答提醒'}
                </span>
                <Toggle checked={notifyClass} onChange={() => setNotifyClass((v) => !v)} label="课堂提醒" />
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">
                  {role === 'teacher' ? '待过目答卷汇总提醒' : '作业与测验截止提醒'}
                </span>
                <Toggle checked={notifyTask} onChange={() => setNotifyTask((v) => !v)} label="作业提醒" />
              </div>
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">夜间免打扰</span>
                <Toggle checked={dndEnabled} onChange={() => setDndEnabled((v) => !v)} label="夜间免打扰" />
              </div>
              <RowButton label="免打扰时段" value={dndRange} onClick={() => onPush({ level: 'dnd_schedule' })} />
            </section>
          </>
        )}

        {/* ==================== L3: 免打扰时段 ==================== */}
        {current.level === 'dnd_schedule' && (
          <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
            {['22:00 - 07:00', '22:30 - 07:30', '23:00 - 08:00', '全天静音（仅保留课堂）'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setDndRange(opt);
                  showToast(`免打扰已设为 ${opt}`);
                  onPop();
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-[14.5px] text-[#181722] tabular-nums">{opt}</span>
                {dndRange === opt && <Check size={17} className="text-[#6355D8]" />}
              </button>
            ))}
          </section>
        )}

        {/* ==================== L2: 通用设置 ==================== */}
        {current.level === 'general_settings' && (
          <>
            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="字体大小" value={fontScale} onClick={() => onPush({ level: 'font_size' })} />
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">护眼阅读模式</span>
                <Toggle checked={eyeCare} onChange={() => setEyeCare((v) => !v)} label="护眼阅读模式" />
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">交互提示音与轻触反馈</span>
                <Toggle checked={soundFeedback} onChange={() => setSoundFeedback((v) => !v)} label="声音与反馈" />
              </div>
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton
                label={role === 'teacher' ? '评分权重与助教规则' : '学习目标与偏好'}
                value={role === 'teacher' ? `作业 ${wHw}%` : `每日 ${dailyGoalMin} 分钟`}
                onClick={() => onPush({ level: 'teaching_rules' })}
              />
              <div className="px-4 py-3.5 flex items-center justify-between">
                <span className="text-[14.5px] text-[#181722]">界面语言</span>
                <span className="text-[13px] text-[#8E8B9E]">简体中文</span>
              </div>
              <RowButton
                label="存储空间与缓存"
                value={`${cacheMb.toFixed(1)} MB`}
                onClick={() => onPush({ level: 'storage_cache' })}
              />
            </section>
          </>
        )}

        {/* ==================== L3: 字体大小 ==================== */}
        {current.level === 'font_size' && (
          <section className="rounded-[16px] bg-white p-4 space-y-5">
            <div className="rounded-[12px] bg-[#F7F7FA] p-4">
              <div
                className={`text-[#181722] leading-relaxed ${
                  fontScale === '紧凑' ? 'text-[13px]' : fontScale === '舒适' ? 'text-[16px]' : 'text-[14.5px]'
                }`}
              >
                预览效果：含受控源单口网络求等效电阻时，独立源置零并保留受控源，在端口外加测试电源求伏安比。
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['紧凑', '标准', '舒适'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setFontScale(sz);
                    showToast(`字号已切换为「${sz}」`);
                  }}
                  className={`h-10 rounded-[12px] text-[13.5px] font-medium cursor-pointer transition-colors ${
                    fontScale === sz
                      ? 'bg-[#181722] text-white'
                      : 'bg-[#F5F4F9] text-[#565366]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ==================== L3: 存储空间 ==================== */}
        {current.level === 'storage_cache' && (
          <section className="rounded-[16px] bg-white p-5 space-y-5">
            <div className="text-center py-2">
              <div className="text-[12.5px] text-[#8E8B9E]">铃后已占用本地空间</div>
              <div className="text-[32px] font-semibold text-[#181722] mt-1 tabular-nums">
                {cacheMb.toFixed(1)} <span className="text-[14px] font-normal text-[#8E8B9E]">MB</span>
              </div>
            </div>
            <div className="divide-y divide-[#F3F2F7] text-[13.5px]">
              <div className="py-3 flex justify-between">
                <span className="text-[#565366]">离线课件与讲义缓存</span>
                <span className="text-[#181722] tabular-nums">{(cacheMb * 0.68).toFixed(1)} MB</span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#565366]">图片与手写答卷缩略图</span>
                <span className="text-[#181722] tabular-nums">{(cacheMb * 0.32).toFixed(1)} MB</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCacheMb(1.2);
                showToast('已清理 23.4 MB 临时缓存');
              }}
              className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={15} />
              <span>一键清理缓存</span>
            </button>
          </section>
        )}

        {/* ==================== L2/L3: 评分权重 / 学习目标 ==================== */}
        {current.level === 'teaching_rules' && (
          <>
            {role === 'teacher' ? (
              <>
                <section className="rounded-[16px] bg-white p-4 space-y-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[14.5px] font-medium text-[#181722]">平时总评权重构成</span>
                    <span className="text-[12.5px] text-[#6355D8] tabular-nums">合计 100%</span>
                  </div>
                  {[
                    { label: '课堂表现与出勤', val: wClass, set: setWClass, max: 40 },
                    { label: '课后作业', val: wHw, set: setWHw, max: 50 },
                    { label: '随堂与章节测试', val: wTest, set: setWTest, max: 40 },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex justify-between text-[13px]">
                        <span className="text-[#565366]">{item.label}</span>
                        <span className="font-semibold text-[#181722] tabular-nums">{item.val}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={item.max}
                        step={5}
                        value={item.val}
                        onChange={(e) => item.set(Number(e.target.value))}
                        className="w-full accent-[#6355D8]"
                      />
                    </div>
                  ))}
                  <div className="pt-2 border-t border-[#F3F2F7] flex justify-between text-[13px]">
                    <span className="text-[#565366]">阶段综合考试（自动补齐）</span>
                    <span className="font-semibold text-[#181722] tabular-nums">{wExam}%</span>
                  </div>
                </section>

                <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
                  <div className="px-4 py-3.5 flex items-center justify-between">
                    <span className="text-[14.5px] text-[#181722]">简答与拍照作业 AI 先行初审</span>
                    <Toggle checked={autoAiPregrade} onChange={() => setAutoAiPregrade((v) => !v)} label="AI 初审" />
                  </div>
                  <div className="px-4 py-3.5 flex items-center justify-between">
                    <span className="text-[14.5px] text-[#181722]">课堂互动加分同步至成绩单</span>
                    <Toggle checked={syncRegularScore} onChange={() => setSyncRegularScore((v) => !v)} label="同步成绩单" />
                  </div>
                </section>
              </>
            ) : (
              <section className="rounded-[16px] bg-white p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[14.5px] font-medium text-[#181722]">每日自习专注目标</span>
                  <span className="text-[14px] font-semibold text-[#6355D8] tabular-nums">{dailyGoalMin} 分钟</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDailyGoalMin(m)}
                      className={`h-9 rounded-[10px] text-[13px] tabular-nums cursor-pointer ${
                        dailyGoalMin === m ? 'bg-[#181722] text-white font-medium' : 'bg-[#F5F4F9] text-[#5C596B]'
                      }`}
                    >
                      {m} 分
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ==================== L2: 隐私与权限 ==================== */}
        {current.level === 'privacy' && (
          <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
            <RowButton label="系统权限管理" value="相机 · 麦克风" onClick={() => onPush({ level: 'permissions' })} />
            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-[14.5px] text-[#181722]">课堂学情实时同步</span>
              <Toggle checked={syncAnalytics} onChange={() => setSyncAnalytics((v) => !v)} label="学情同步" />
            </div>
            <RowButton label="隐私政策摘要" onClick={() => onPush({ level: 'privacy_policy' })} />
          </section>
        )}

        {/* ==================== L3: 系统权限管理 ==================== */}
        {current.level === 'permissions' && (
          <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[14.5px] text-[#181722]">相机与相册</div>
                <div className="text-[12px] text-[#8E8B9E] mt-0.5">用于简答题拍照作答与实验板书扫描</div>
              </div>
              <Toggle checked={camPerm} onChange={() => setCamPerm((v) => !v)} label="相机权限" />
            </div>
            <div className="px-4 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[14.5px] text-[#181722]">麦克风</div>
                <div className="text-[12px] text-[#8E8B9E] mt-0.5">用于语音提问与课堂复盘速记</div>
              </div>
              <Toggle checked={micPerm} onChange={() => setMicPerm((v) => !v)} label="麦克风权限" />
            </div>
          </section>
        )}

        {/* ==================== L3: 隐私政策摘要 ==================== */}
        {current.level === 'privacy_policy' && (
          <section className="rounded-[16px] bg-white p-5 space-y-3 text-[13.5px] leading-[1.7] text-[#454254]">
            <h2 className="text-[16px] font-semibold text-[#181722]">铃后隐私保护承诺</h2>
            <p>1. 您的课程资料、学生答卷与课堂互动记录仅用于本课程教学闭环，严格隔离于所属班级授权范围。</p>
            <p>2. 拍照上传的手写推导图片仅用于当次批阅与个人错题回顾，不会对外公开展示或用于第三方商业用途。</p>
            <p>3. 您可随时在「通用设置 → 存储空间」清理本地缓存，或在「账号与安全」管理已登录设备。</p>
          </section>
        )}

        {/* ==================== L2: 帮助与反馈 ==================== */}
        {current.level === 'help_feedback' && (
          <>
            <section className="rounded-[16px] bg-white overflow-hidden">
              <div className="px-4 pt-3.5 pb-1.5 text-[12px] font-medium text-[#8E8B9E]">常见问题</div>
              <div className="divide-y divide-[#F3F2F7]">
                {faqs.map((item) => (
                  <RowButton
                    key={item.id}
                    label={item.q}
                    onClick={() => onPush({ level: 'faq_detail', faqId: item.id })}
                  />
                ))}
              </div>
            </section>

            <section className="rounded-[16px] bg-white overflow-hidden">
              <RowButton
                label="提交意见反馈"
                value={fbHistory.length > 0 ? `已提交 ${fbHistory.length} 条` : undefined}
                onClick={() => onPush({ level: 'feedback_form' })}
              />
            </section>
          </>
        )}

        {/* ==================== L3: FAQ 详情 ==================== */}
        {current.level === 'faq_detail' && (() => {
          const faq = faqs.find((f) => f.id === current.faqId) || faqs[0];
          return (
            <section className="rounded-[16px] bg-white p-5 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#181722] leading-snug">{faq.q}</h2>
              <p className="text-[14px] leading-[1.75] text-[#444153]">{faq.a}</p>
              <div className="pt-3 border-t border-[#F3F2F7] flex items-center justify-between">
                <span className="text-[12.5px] text-[#8E8B9E]">这条解答有帮助吗？</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => showToast('感谢认可')}
                    className="h-8 px-3.5 rounded-full bg-[#F5F4F9] text-[12px] text-[#282538] cursor-pointer"
                  >
                    有帮助
                  </button>
                  <button
                    type="button"
                    onClick={() => onPush({ level: 'feedback_form' })}
                    className="h-8 px-3.5 rounded-full bg-[#F5F4F9] text-[12px] text-[#6355D8] cursor-pointer"
                  >
                    去反馈
                  </button>
                </div>
              </div>
            </section>
          );
        })()}

        {/* ==================== L3: 意见反馈表单 ==================== */}
        {current.level === 'feedback_form' && (
          <>
            <section className="rounded-[16px] bg-white p-4 space-y-4">
              <div className="flex items-center gap-2">
                {(['功能建议', '界面体验', '异常反馈'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFbCategory(cat)}
                    className={`h-8 px-3.5 rounded-full text-[12.5px] cursor-pointer transition-colors ${
                      fbCategory === cat ? 'bg-[#181722] text-white font-medium' : 'bg-[#F5F4F9] text-[#5C596B]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <textarea
                rows={5}
                value={fbText}
                onChange={(e) => setFbText(e.target.value)}
                placeholder="请描述你遇到的问题或改进想法，我们会持续优化…"
                className="w-full p-3.5 rounded-[12px] bg-[#F6F6F9] text-[14px] text-[#181722] placeholder:text-[#9E9BAC] outline-none resize-none"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = fbText.trim();
                  if (!clean) {
                    showToast('请先输入反馈内容');
                    return;
                  }
                  setFbHistory((prev) => [{ id: `fb-${Date.now()}`, cat: fbCategory, text: clean, time: formatYMDHM() }, ...prev]);
                  setFbText('');
                  showToast('已提交反馈，感谢支持');
                }}
                className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
              >
                提交反馈
              </button>
            </section>

            {fbHistory.length > 0 && (
              <section className="rounded-[16px] bg-white p-4 space-y-3">
                <div className="text-[12.5px] text-[#8E8B9E]">最近提交</div>
                {fbHistory.map((item) => (
                  <div key={item.id} className="pt-2 border-t border-[#F3F2F7] first:border-t-0 first:pt-0">
                    <div className="flex justify-between text-[12px] text-[#8E8B9E]">
                      <span>{item.cat}</span>
                      <span className="tabular-nums">{item.time}</span>
                    </div>
                    <p className="text-[13.5px] text-[#181722] mt-1">{item.text}</p>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {/* ==================== L2: 关于铃后 ==================== */}
        {current.level === 'about' && (
          <>
            <section className="py-6 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-[20px] bg-[#181722] text-white flex items-center justify-center shadow-sm">
                <span className="text-[22px] font-semibold tracking-tight">铃</span>
              </div>
              <div className="mt-3.5 text-[18px] font-semibold text-[#181722]">铃后 AFTERBELL</div>
              <div className="mt-1 text-[12.5px] text-[#8E8B9E] tabular-nums">Version 4.3.0</div>
            </section>

            <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7] overflow-hidden">
              <RowButton label="功能介绍" onClick={() => onPush({ level: 'about_features' })} />
              <RowButton label="版本更新日志" onClick={() => onPush({ level: 'about_changelog' })} />
              <RowButton label="用户服务协议" onClick={() => onPush({ level: 'about_terms' })} />
              <RowButton label="检查新版本" value="已是最新" onClick={() => showToast('当前已是最新版本 v4.3.0')} />
            </section>

            {onBackToLanding && (
              <section className="rounded-[16px] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={onBackToLanding}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-[#FAFAFC] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[14.5px] text-[#181722]">
                    <Globe size={16} className="text-[#6E6B7E]" />
                    <span>访问铃后官网</span>
                  </span>
                  <ChevronRight size={15.5} className="text-[#B8B5C4]" />
                </button>
              </section>
            )}
          </>
        )}

        {/* ==================== L3: 关于子页 ==================== */}
        {current.level === 'about_features' && (
          <section className="rounded-[16px] bg-white p-5 space-y-3 text-[13.5px] leading-[1.7] text-[#454254]">
            <h2 className="text-[16px] font-semibold text-[#181722]">高校教学全闭环智能体</h2>
            <p>铃后围绕课前资料沉淀、课中双端实时互动（口令签到、抢答加分、自由快问快答）、课后 AI 复盘与作业初审构建极简无缝的教与学体验。</p>
            <p>支持 35–100+ 人大班高效管理、四维平时成绩一键导出，以及基于小铃助教的苏格拉底式启发答疑。</p>
          </section>
        )}

        {current.level === 'about_changelog' && (
          <section className="rounded-[16px] bg-white p-5 space-y-4">
            {[
              { ver: 'v4.3.0', date: '2026.12', desc: '全面焕新移动端极简视觉体系；升级开放式自由快问快答、7 大教师资料分类、多课型复盘档案与旗舰级即时消息室。' },
              { ver: 'v4.2.0', date: '2026.11', desc: '新增四维平时成绩核算与 Excel/PDF 导出，支持课后巩固与资料专题分轨出题。' },
            ].map((log) => (
              <div key={log.ver} className="space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] font-semibold text-[#181722] tabular-nums">{log.ver}</span>
                  <span className="text-[12px] text-[#8E8B9E] tabular-nums">{log.date}</span>
                </div>
                <p className="text-[13.5px] leading-[1.65] text-[#524F61]">{log.desc}</p>
              </div>
            ))}
          </section>
        )}

        {current.level === 'about_terms' && (
          <section className="rounded-[16px] bg-white p-5 space-y-3 text-[13.5px] leading-[1.7] text-[#454254]">
            <h2 className="text-[16px] font-semibold text-[#181722]">用户服务协议摘要</h2>
            <p>本服务面向高校授课教师与在籍学生提供课堂协同与学习辅助功能。教师对其上传的原创课件与试题享有完整知识产权；学生仅限在授权班级内学习使用。</p>
          </section>
        )}
      </div>
    </div>
  );
};
