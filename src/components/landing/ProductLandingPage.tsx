import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  Compass,
  GraduationCap,
  Lock,
  LogIn,
  Monitor,
  Radar,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { APP_ICON_VARIANTS, useTheme } from '../../context/ThemeContext';
import { AfterBellLogo } from '../ui/AfterBellBrand';
import { AtmosphericBackdrop } from '../ui/AtmosphericBackdrop';
import { InlineThemeSwitcher } from '../ui/Primitives';

export type LoginRole = 'teacher' | 'student';
export type LoginDevice = 'web' | 'mobile';

interface ProductLandingPageProps {
  onLogin: (role: LoginRole, device: LoginDevice) => void;
}

const BRAND_SWATCHES = [
  { hex: '#6C5CE7', name: '理性蓝紫', role: '主品牌色 · 思维与专注' },
  { hex: '#8FA8FF', name: '天际浅蓝', role: '柔光过渡 · 清透与呼吸' },
  { hex: '#FFD9A8', name: '暖日落橙', role: '霞光暖调 · 希望与延续' },
];

export const ProductLandingPage: React.FC<ProductLandingPageProps> = ({ onLogin }) => {
  const { iconVariant, setIconVariant } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [heroRole, setHeroRole] = useState<LoginRole>('teacher');
  const [heroDevice, setHeroDevice] = useState<LoginDevice>('web');
  const [accountInput, setAccountInput] = useState('T202408 · 周明远教授');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'web' | 'mobile'>('web');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const syncRole = (nextRole: LoginRole) => {
    setHeroRole(nextRole);
    setAccountInput(nextRole === 'teacher' ? 'T202408 · 周明远教授' : '20240108 · 林清晏（电气2401）');
  };

  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    setCopiedHex(hex);
    window.setTimeout(() => setCopiedHex(null), 1500);
  };

  const submitLogin = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(heroRole, heroDevice);
  };

  return (
    <div className="min-h-dvh w-full relative text-[var(--text-primary)] overflow-x-hidden">
      {/* Melodify Two-Tier Fixed Sunrise Mountain Wallpaper (Crisp at Hero -> Soft Blur on Scroll) */}
      <AtmosphericBackdrop blurPx={scrolled ? 12 : 2} veilOpacity={scrolled ? 0.28 : 0.08} />

      {/* ==================== STICKY MELODIFY FROSTED NAVBAR ==================== */}
      <header
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
          scrolled ? 'melodify-nav-scrolled py-2.5' : 'bg-transparent py-4'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 flex items-center justify-between gap-4">
          {/* Brand Lockup */}
          <a href="#top" className="flex items-center gap-3 group">
            <AfterBellLogo size={38} />
            <div>
              <div className="text-[18px] font-bold tracking-[0.06em] text-[var(--brand-ink)] leading-none">铃后</div>
              <div className="text-[9.5px] font-semibold tracking-[0.28em] text-[var(--text-secondary)] uppercase mt-1 leading-none">
                AFTERBELL
              </div>
            </div>
          </a>

          {/* Center Anchor Navigation */}
          <nav className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/55 backdrop-blur-xl border border-white/75 shadow-xs text-[13px] font-medium">
            {[
              { href: '#brand-system', label: '视觉体系' },
              { href: '#symbol-meaning', label: '标志释义' },
              { href: '#dual-preview', label: '双端体验' },
              { href: '#ai-capabilities', label: '教学智能体' },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="px-3.5 py-1.5 rounded-full text-[var(--text-primary)] hover:bg-white/85 hover:text-[var(--accent)] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right: Theme Switcher + SUPER PROMINENT LOGIN CTA */}
          <div className="flex items-center gap-2.5">
            <InlineThemeSwitcher compact />
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="h-10 px-5 rounded-full specular-btn-primary text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer ring-2 ring-white/75"
            >
              <LogIn size={15} />
              <span>立即登录</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* ==================== MAIN CONTENT OVER ATMOSPHERIC CANVAS ==================== */}
      <main id="top" className="relative z-10">
        {/* SECTION 1: FULL-VIEWPORT HERO (IMAGE 3 COMPOSITION + UNMISSABLE LOGIN GATEWAY!) */}
        <section className="min-h-[min(860px,100dvh)] pt-24 pb-12 px-5 md:px-8 flex flex-col justify-center">
          <div className="max-w-[1280px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left 7: Image 3 Hero Brand Manifesto */}
            <div className="lg:col-span-7 space-y-7">
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/62 backdrop-blur-xl border border-white/80 shadow-xs text-[12px] font-medium text-[var(--brand-ink)]">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                <span>轻新拟态 · 磨砂柔光 · 东方极简高校教育智能体</span>
              </div>

              {/* Iconic Image 3 Hero Lockup */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                <div className="animate-float-slow">
                  <AfterBellLogo size={112} framed={false} />
                </div>
                <div className="space-y-2">
                  <h1 className="text-[54px] sm:text-[64px] font-bold tracking-[0.06em] text-[var(--brand-ink)] leading-none drop-shadow-[0_2px_18px_rgba(255,255,255,0.85)]">
                    铃后
                  </h1>
                  <div className="text-[16px] sm:text-[18px] font-semibold tracking-[0.38em] text-[var(--brand-ink)]/80 uppercase pl-1">
                    AFTERBELL
                  </div>
                </div>
              </div>

              {/* Editorial Slogan Block Matching Image 3 Top Right */}
              <div className="max-w-[540px] pl-5 border-l-2 border-white/85 space-y-2.5">
                <p className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.01em] text-[var(--brand-ink)] leading-snug">
                  铃声之后，求知仍在继续。
                </p>
                <div className="w-12 h-[3px] rounded-full brand-gradient-bar" />
                <p className="text-[15px] text-[var(--text-secondary)] tracking-[0.04em]">
                  Beyond the bell, learning goes on.
                </p>
                <p className="text-[13.5px] text-[var(--text-secondary)]/90 leading-relaxed pt-1">
                  下课铃不是学习的终点，而是向外探索的起点。融合每日 07:00 教学静默巡检、苏格拉底启发式 AI 助教、作业 10 秒验真与同问广场，陪伴高校师生持续生长。
                </p>
              </div>

              {/* Secondary Quick Jump Pills */}
              <div className="flex items-center gap-3 flex-wrap pt-1">
                <a
                  href="#brand-system"
                  className="h-11 px-5 rounded-full bg-white/66 hover:bg-white/90 backdrop-blur-xl border border-white/85 text-[13.5px] font-medium text-[var(--brand-ink)] inline-flex items-center gap-2 shadow-sm transition-all"
                >
                  <span>浏览品牌视觉规范</span>
                  <ChevronDown size={15} />
                </a>
                <button
                  type="button"
                  onClick={() => onLogin('student', 'mobile')}
                  className="h-11 px-5 rounded-full bg-white/48 hover:bg-white/80 backdrop-blur-xl border border-white/75 text-[13.5px] font-medium text-[var(--brand-ink)] inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Smartphone size={15} className="text-[var(--accent)]" />
                  <span>直接预览手机伴学端</span>
                </button>
              </div>
            </div>

            {/* Right 5: SUPER PROMINENT MELODIFY FROSTED-GLASS LOGIN PORTAL CARD */}
            <div className="lg:col-span-5">
              <div className="melodify-glass p-7 md:p-8 relative overflow-hidden shadow-[0_28px_72px_-20px_rgba(68,58,148,0.28)]">
                {/* Top Signature Luminous Brand Gradient Ribbon */}
                <div className="absolute top-0 left-0 right-0 h-[4px] brand-gradient-bar" />

                <div className="flex items-center justify-between gap-3 mb-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="melodify-bar" />
                      <h2 className="text-[20px] font-bold text-[var(--brand-ink)]">登录铃后工作台</h2>
                    </div>
                    <p className="text-[12.5px] text-[var(--text-secondary)] mt-1">
                      选择身份与终端形态，一键进入演示空间
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold">
                    免密直通演示
                  </span>
                </div>

                <form onSubmit={submitLogin} className="space-y-4">
                  {/* Prominent Role Selector Cards */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => syncRole('teacher')}
                      className={`p-3.5 rounded-[18px] border text-left transition-all cursor-pointer ${
                        heroRole === 'teacher'
                          ? 'bg-white/92 border-[var(--accent)] shadow-[0_10px_24px_-12px_rgba(108,92,231,0.34)]'
                          : 'bg-white/45 border-white/75 hover:bg-white/75'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`w-8 h-8 rounded-[11px] flex items-center justify-center ${
                            heroRole === 'teacher' ? 'specular-btn-primary' : 'bg-white/80 text-[var(--text-secondary)]'
                          }`}
                        >
                          <Users size={15} />
                        </span>
                        {heroRole === 'teacher' && <Check size={14} className="text-[var(--accent)]" />}
                      </div>
                      <div className="text-[14px] font-semibold text-[var(--brand-ink)]">教师端登录</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">AI 教研台 · 3 班联动</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => syncRole('student')}
                      className={`p-3.5 rounded-[18px] border text-left transition-all cursor-pointer ${
                        heroRole === 'student'
                          ? 'bg-white/92 border-[var(--accent)] shadow-[0_10px_24px_-12px_rgba(108,92,231,0.34)]'
                          : 'bg-white/45 border-white/75 hover:bg-white/75'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`w-8 h-8 rounded-[11px] flex items-center justify-center ${
                            heroRole === 'student' ? 'specular-btn-primary' : 'bg-white/80 text-[var(--text-secondary)]'
                          }`}
                        >
                          <GraduationCap size={16} />
                        </span>
                        {heroRole === 'student' && <Check size={14} className="text-[var(--accent)]" />}
                      </div>
                      <div className="text-[14px] font-semibold text-[var(--brand-ink)]">学生端登录</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">伴学助教 · 同问微测</div>
                    </button>
                  </div>

                  {/* Device Mode Selector */}
                  <div className="flex items-center justify-between gap-2 p-1.5 rounded-full segmented-track">
                    <button
                      type="button"
                      onClick={() => setHeroDevice('web')}
                      className={`flex-1 h-8.5 rounded-full text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        heroDevice === 'web'
                          ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Monitor size={14} />
                      <span>网页端 Web</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroDevice('mobile')}
                      className={`flex-1 h-8.5 rounded-full text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        heroDevice === 'mobile'
                          ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Smartphone size={14} />
                      <span>手机端 Mobile</span>
                    </button>
                  </div>

                  {/* Frosted Credential Inputs */}
                  <div className="space-y-2.5">
                    <div className="surface-recessed h-11 px-4 flex items-center gap-2.5">
                      <User size={15} className="text-[var(--accent)] shrink-0" />
                      <input
                        type="text"
                        value={accountInput}
                        onChange={(e) => setAccountInput(e.target.value)}
                        aria-label="教学账号"
                        className="w-full bg-transparent text-[13px] font-medium outline-none"
                      />
                    </div>
                    <div className="surface-recessed h-11 px-4 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5">
                        <Lock size={15} className="text-[var(--text-muted)] shrink-0" />
                        <span className="text-[13px] tracking-[0.24em] text-[var(--text-secondary)]">••••••••</span>
                      </div>
                      <span className="text-[11px] text-[var(--positive)] inline-flex items-center gap-1">
                        <ShieldCheck size={12} />
                        <span>校园统一认证已就绪</span>
                      </span>
                    </div>
                  </div>

                  {/* UNMISSABLE PRIMARY LOGIN CTA */}
                  <button
                    type="submit"
                    className="w-full h-12 rounded-full afterbell-hero-banner text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95 active:scale-[0.99] transition-all"
                  >
                    <LogIn size={17} />
                    <span>
                      进入{heroRole === 'teacher' ? '教师' : '学生'}
                      {heroDevice === 'web' ? '网页端' : '手机端'}工作台
                    </span>
                    <ArrowRight size={16} />
                  </button>

                  {/* 1-Click 4-Mode Direct Entry Strip */}
                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11.5px] text-[var(--text-secondary)]">
                    <span>四端快捷直达：</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => onLogin('teacher', 'web')} className="hover:text-[var(--accent)] font-medium cursor-pointer">
                        教·网页
                      </button>
                      <span className="opacity-35">/</span>
                      <button type="button" onClick={() => onLogin('teacher', 'mobile')} className="hover:text-[var(--accent)] font-medium cursor-pointer">
                        教·手机
                      </button>
                      <span className="opacity-35">/</span>
                      <button type="button" onClick={() => onLogin('student', 'web')} className="hover:text-[var(--accent)] font-medium cursor-pointer">
                        学·网页
                      </button>
                      <span className="opacity-35">/</span>
                      <button type="button" onClick={() => onLogin('student', 'mobile')} className="hover:text-[var(--accent)] font-medium cursor-pointer">
                        学·手机
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== SECTION 2: IMAGE 3 MIDDLE 3-COLUMN BRAND SPEC (MELODIFY FROSTED GLASS) ==================== */}
        <section id="brand-system" className="py-10 px-5 md:px-8">
          <div className="max-w-[1280px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Column 1: 图标变体 (Interactive!) */}
            <div className="melodify-glass melodify-glass-hover p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="melodify-bar" />
                  <h2 className="text-[16px] font-bold text-[var(--brand-ink)]">图标变体</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">点击实时切换</span>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1">
                {APP_ICON_VARIANTS.map((v) => {
                  const active = iconVariant === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setIconVariant(v.id)}
                      className={`p-3 rounded-[20px] border flex flex-col items-center gap-2.5 cursor-pointer transition-all ${
                        active
                          ? 'bg-white/85 border-[var(--accent)] shadow-[0_8px_22px_-10px_rgba(108,92,231,0.34)]'
                          : 'bg-white/40 border-white/75 hover:bg-white/70'
                      }`}
                    >
                      <AfterBellLogo size={56} variant={v.id} />
                      <div className="text-center">
                        <div className="text-[12px] font-semibold text-[var(--brand-ink)]">{v.label}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{v.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 2: 色彩体系 (Exact Image 3 Gradient Pill + 3 Swatches) */}
            <div className="melodify-glass melodify-glass-hover p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="melodify-bar" />
                  <h2 className="text-[16px] font-bold text-[var(--brand-ink)]">色彩体系</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">蓝紫理性 → 暖橙希望</span>
              </div>

              {/* Signature Smooth Gradient Capsule Bar */}
              <div className="h-11 w-full rounded-full brand-gradient-bar shadow-[0_12px_24px_-12px_rgba(108,92,231,0.45)] border border-white/60" />

              {/* 3 Clickable Brand Swatches */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                {BRAND_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => handleCopyHex(sw.hex)}
                    className="flex flex-col items-center gap-1.5 p-2 rounded-[16px] hover:bg-white/60 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-10 h-10 rounded-full shadow-sm border-2 border-white"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <span className="font-mono-num text-[12px] font-semibold text-[var(--brand-ink)]">
                      {copiedHex === sw.hex ? '已复制' : sw.hex}
                    </span>
                    <span className="text-[10.5px] text-[var(--text-muted)]">{sw.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Column 3: 设计理念 (Exact Image 3 Icon Equation) */}
            <div className="melodify-glass melodify-glass-hover p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="melodify-bar" />
                  <h2 className="text-[16px] font-bold text-[var(--brand-ink)]">设计理念</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">东方极简隐喻</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3">
                <div className="flex flex-col items-center text-center gap-2 flex-1">
                  <div className="w-12 h-12 rounded-[16px] bg-white/78 border border-white flex items-center justify-center text-[var(--brand-ink)] shadow-xs">
                    <Bell size={22} strokeWidth={1.65} />
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--brand-ink)]">铃声</div>
                  <div className="text-[11px] text-[var(--text-muted)]">课堂的结束</div>
                </div>

                <span className="text-[18px] font-light text-[var(--text-muted)] -mt-8">+</span>

                <div className="flex flex-col items-center text-center gap-2 flex-1">
                  <div className="w-12 h-12 rounded-[16px] bg-white/78 border border-white flex items-center justify-center text-[var(--brand-ink)] shadow-xs">
                    <BookOpen size={22} strokeWidth={1.65} />
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--brand-ink)]">书页</div>
                  <div className="text-[11px] text-[var(--text-muted)]">知识的延续</div>
                </div>

                <span className="text-[18px] font-light text-[var(--text-muted)] -mt-8">+</span>

                <div className="flex flex-col items-center text-center gap-2 flex-1">
                  <div className="w-12 h-12 rounded-[16px] bg-white/78 border border-white flex items-center justify-center shadow-xs">
                    <svg width="26" height="22" viewBox="0 0 28 22" fill="none">
                      <path d="M4 16 C8 6, 20 6, 24 16" stroke="#FFD9A8" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M2 18 C9 12, 19 12, 26 18" stroke="#23294D" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--brand-ink)]">延展</div>
                  <div className="text-[11px] text-[var(--text-muted)]">更广阔的探索</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== SECTION 3: IMAGE 3 BOTTOM TRIPTYCH (标志释义 + 手机真机展示 + 云雾日出 KV) ==================== */}
        <section id="symbol-meaning" className="py-6 px-5 md:px-8">
          <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 4: 标志释义 */}
            <div className="lg:col-span-4 melodify-glass melodify-glass-hover p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-2.5">
                <span className="melodify-bar" />
                <h2 className="text-[16px] font-bold text-[var(--brand-ink)]">标志释义</h2>
              </div>

              <div className="flex items-center justify-between gap-2 py-2">
                <div className="flex-1 flex flex-col items-center text-center gap-2">
                  <svg width="46" height="36" viewBox="0 0 56 44" fill="none">
                    <path d="M10 34 C12 10, 44 10, 46 34" stroke="#5A638D" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                  <div className="text-[12.5px] font-semibold text-[var(--brand-ink)]">铃声的弧形</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">起点 / 转折</div>
                </div>

                <span className="text-[16px] text-[var(--text-muted)] -mt-8">+</span>

                <div className="flex-1 flex flex-col items-center text-center gap-2">
                  <svg width="48" height="38" viewBox="0 0 56 44" fill="none">
                    <path d="M10 36 L12 12 C18 6, 30 5, 36 8 L36 34 Z" fill="#8D95B8" fillOpacity="0.72" />
                    <path d="M36 16 C43 16, 47 20, 47 26 L47 36 L36 34 Z" fill="#B6BCD4" fillOpacity="0.82" />
                  </svg>
                  <div className="text-[12.5px] font-semibold text-[var(--brand-ink)]">翻开的书页</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">学习 / 知识</div>
                </div>

                <span className="text-[16px] text-[var(--text-muted)] -mt-8">+</span>

                <div className="flex-1 flex flex-col items-center text-center gap-2">
                  <svg width="48" height="36" viewBox="0 0 56 44" fill="none">
                    <path d="M6 28 C20 18, 36 18, 50 28 C37 22, 19 22, 6 28 Z" fill="#5A638D" />
                  </svg>
                  <div className="text-[12.5px] font-semibold text-[var(--brand-ink)]">延伸的地平线</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">持续 / 探索</div>
                </div>
              </div>

              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed pt-2 border-t border-[var(--border)]">
                全部图形由流畅大曲率贝塞尔曲线构成，薄片层叠、无尖锐直角，呈现薄亚克力般的通透光感。
              </p>
            </div>

            {/* Center 3: Image 3 Deep-Indigo Mobile Mockup Spotlight */}
            <button
              type="button"
              onClick={() => onLogin('student', 'mobile')}
              className="lg:col-span-3 group rounded-[24px] p-5 relative overflow-hidden border border-white/80 shadow-[0_22px_50px_-20px_rgba(35,41,77,0.34)] flex flex-col items-center justify-between text-center cursor-pointer transition-transform duration-300 hover:-translate-y-1"
              style={{
                background: 'linear-gradient(155deg, #272E58 0%, #1B2040 58%, #363366 100%)',
              }}
            >
              <div className="w-full flex items-center justify-between text-[11px] font-mono-num text-white/75 px-1">
                <span>9:41</span>
                <span className="w-14 h-3.5 rounded-full bg-black/55" />
                <span>5G</span>
              </div>

              <div className="my-4 flex flex-col items-center gap-3">
                <div className="group-hover:scale-105 transition-transform duration-300">
                  <AfterBellLogo size={78} variant="light" />
                </div>
                <div className="text-[17px] font-semibold tracking-[0.1em] text-white">铃后</div>
              </div>

              <span className="px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 backdrop-blur-md">
                <Smartphone size={12} />
                <span>点击预览手机端</span>
              </span>
            </button>

            {/* Right 5: Image 3 Sunrise Mountain KV Card */}
            <div className="lg:col-span-5 rounded-[24px] relative overflow-hidden border border-white/80 shadow-[0_22px_50px_-20px_rgba(68,58,148,0.28)] min-h-[250px] flex flex-col justify-between p-7 group">
              <img
                src="./afterbell-horizon.jpg"
                alt="铃后日出山峦主视觉"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-tr from-[#23294d]/55 via-[#6c5ce7]/18 to-transparent" />

              <div className="relative z-10 flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-white/22 backdrop-blur-md border border-white/35 text-white text-[11px] font-medium">
                  BRAND KEY VISUAL · 衍生主视觉
                </span>
                <AfterBellLogo size={42} variant="glass" />
              </div>

              <div className="relative z-10 flex items-end justify-between gap-4 pt-10">
                <div>
                  <div className="text-[32px] font-bold tracking-[0.08em] text-white leading-none drop-shadow-sm">
                    铃后
                  </div>
                  <div className="text-[12px] tracking-[0.34em] text-white/85 uppercase mt-1.5">
                    AFTERBELL
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="h-10 px-5 rounded-full bg-white/92 hover:bg-white text-[var(--brand-ink)] text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-all"
                >
                  <span>立即登录体验</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== SECTION 4: DUAL-MODE PREVIEW & AI AGENT CAPABILITIES ==================== */}
        <section id="dual-preview" className="py-10 px-5 md:px-8">
          <div className="max-w-[1280px] mx-auto space-y-6">
            <div className="melodify-glass p-6 md:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-[600px]">
                <div className="flex items-center gap-2.5">
                  <span className="melodify-bar" />
                  <h2 className="text-[22px] font-bold text-[var(--brand-ink)]">网页端 × 手机端 · 四态独立排版</h2>
                </div>
                <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">
                  网页端提供宽屏多维数据总览、渐变柱状趋势与专注环；手机端采用轻量化伴学卡片、横向课后延展滑块与底部悬浮 AI 星芒球，真正做到四端量身定制。
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <div className="p-1 rounded-full segmented-track inline-flex">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('web')}
                    className={`h-8.5 px-4 rounded-full text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer ${
                      previewTab === 'web' ? 'segmented-thumb font-semibold text-[var(--brand-ink)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Monitor size={14} />
                    <span>网页端排版</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('mobile')}
                    className={`h-8.5 px-4 rounded-full text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer ${
                      previewTab === 'mobile' ? 'segmented-thumb font-semibold text-[var(--brand-ink)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Smartphone size={14} />
                    <span>手机端排版</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onLogin('teacher', previewTab)}
                  className="h-10 px-4.5 rounded-full specular-btn-primary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>体验教师{previewTab === 'web' ? '网页端' : '手机端'}</span>
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onLogin('student', previewTab)}
                  className="h-10 px-4.5 rounded-full specular-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>体验学生{previewTab === 'web' ? '网页端' : '手机端'}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>

            {/* 4 Core AI Agent Capability Frosted Glass Cards */}
            <div id="ai-capabilities" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  icon: Radar,
                  tag: '每日 07:00',
                  title: '静默巡检审批闸',
                  desc: '自动汇总平行班错题与未交名单，仅生成草稿待教师一键拍板。',
                  tone: '#6C5CE7',
                },
                {
                  icon: Sparkles,
                  tag: '苏格拉底引导',
                  title: '启发式 AI 助教',
                  desc: '拒绝直接抛答案，结合电路原理知识图谱分步引导推导破题。',
                  tone: '#5678DC',
                },
                {
                  icon: ClipboardCheck,
                  tag: '反抄袭闭环',
                  title: '作业初审与 10 秒验真',
                  desc: '多维量规自动初评，命中异常即触发 10 秒核心物理依据追问。',
                  tone: '#438D78',
                },
                {
                  icon: Compass,
                  tag: '双行分类快搜',
                  title: '同问广场与跨班学情',
                  desc: '按知识点与问题类型聚合共性困惑，一次解答惠及全部平行班。',
                  tone: '#C47D3B',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="melodify-glass melodify-glass-hover p-6 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span
                        className="w-11 h-11 rounded-[15px] bg-white/82 border border-white flex items-center justify-center shadow-xs"
                        style={{ color: item.tone }}
                      >
                        <Icon size={20} strokeWidth={1.7} />
                      </span>
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/70 text-[var(--text-secondary)]">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="text-[16px] font-bold text-[var(--brand-ink)]">{item.title}</h3>
                    <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== SECTION 5: BOTTOM PROMINENT LOGIN BANNER & FOOTER ==================== */}
        <section className="pt-4 pb-16 px-5 md:px-8">
          <div className="max-w-[1280px] mx-auto afterbell-hero-banner p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 text-white">
            <div className="space-y-2 text-center md:text-left">
              <div className="text-[12px] tracking-[0.22em] uppercase text-white/85">
                BEYOND THE BELL · LEARNING GOES ON
              </div>
              <h2 className="text-[26px] md:text-[30px] font-bold tracking-[-0.01em]">
                铃声之后，开启你的轻量化伴学与智能教研
              </h2>
              <p className="text-[13.5px] text-white/85">
                无需繁琐配置，立即登录进入完整可交互的「电路原理」教师端与学生端。
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => onLogin('teacher', 'web')}
                className="h-12 px-6 rounded-full bg-white text-[var(--brand-ink)] font-semibold text-[14px] inline-flex items-center gap-2 shadow-lg hover:scale-[1.02] transition-transform cursor-pointer"
              >
                <Users size={16} className="text-[var(--accent)]" />
                <span>教师端登录</span>
              </button>
              <button
                type="button"
                onClick={() => onLogin('student', 'web')}
                className="h-12 px-6 rounded-full bg-white/22 hover:bg-white/32 backdrop-blur-md border border-white/55 text-white font-semibold text-[14px] inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                <GraduationCap size={17} />
                <span>学生端登录</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <footer className="max-w-[1280px] mx-auto mt-8 text-center text-[12px] text-[var(--text-secondary)]">
            铃后 AFTERBELL · 电路原理教学智能体 V8.1 · 轻新拟态磨砂柔光视觉体系
          </footer>
        </section>
      </main>

      {/* ==================== MELODIFY FROSTED GLASS LOGIN MODAL ==================== */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1e2445]/35 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLoginModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-elevated view-enter w-full max-w-[440px] p-7 relative overflow-hidden space-y-5"
          >
            <div className="absolute top-0 left-0 right-0 h-[4px] brand-gradient-bar" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AfterBellLogo size={40} />
                <div>
                  <h3 className="text-[18px] font-bold text-[var(--brand-ink)]">登录铃后 AFTERBELL</h3>
                  <p className="text-[12px] text-[var(--text-muted)]">铃声之后，求知仍在继续</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                aria-label="关闭登录弹窗"
                className="w-8 h-8 rounded-full hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={submitLogin} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => syncRole('teacher')}
                  className={`h-11 rounded-[14px] border text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    heroRole === 'teacher'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-white/70 border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Users size={15} />
                  <span>教师身份</span>
                </button>
                <button
                  type="button"
                  onClick={() => syncRole('student')}
                  className={`h-11 rounded-[14px] border text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    heroRole === 'student'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-white/70 border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  <GraduationCap size={16} />
                  <span>学生身份</span>
                </button>
              </div>

              <div className="flex items-center gap-2 p-1 rounded-full segmented-track">
                <button
                  type="button"
                  onClick={() => setHeroDevice('web')}
                  className={`flex-1 h-8.5 rounded-full text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    heroDevice === 'web' ? 'segmented-thumb font-semibold text-[var(--brand-ink)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Monitor size={13} />
                  <span>网页端 Web</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHeroDevice('mobile')}
                  className={`flex-1 h-8.5 rounded-full text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    heroDevice === 'mobile' ? 'segmented-thumb font-semibold text-[var(--brand-ink)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Smartphone size={13} />
                  <span>手机端 Mobile</span>
                </button>
              </div>

              <div className="surface-recessed h-11 px-4 flex items-center gap-2.5">
                <User size={15} className="text-[var(--accent)]" />
                <input
                  type="text"
                  value={accountInput}
                  onChange={(e) => setAccountInput(e.target.value)}
                  className="w-full bg-transparent text-[13px] font-medium outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full afterbell-hero-banner text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn size={16} />
                <span>立即进入工作台</span>
                <ArrowRight size={15} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
