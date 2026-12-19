import React, { useLayoutEffect, useRef } from 'react';
import { softPress } from './SoftPress';
import { ChevronLeft, Wifi } from 'lucide-react';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';

/** Crisp Dark/Light Simulated iOS Status Bar */
export const PhoneStatusBar: React.FC<{ tone: 'light' | 'dark' }> = ({ tone }) => {
  const isLight = tone === 'light';
  const colorCls = isLight
    ? 'text-white drop-shadow-[0_1px_2px_rgba(32,22,64,0.35)]'
    : 'text-[#181624]';
  return (
    <div className={`flex items-center justify-between px-5 pt-2.5 pb-1 text-[12px] font-semibold tracking-tight ${colorCls}`}>
      <span className="tabular-nums">9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="15" height="10" viewBox="0 0 15 10" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="6.6" width="2.3" height="3.2" rx="0.6" />
          <rect x="4.2" y="4.6" width="2.3" height="5.2" rx="0.6" />
          <rect x="7.9" y="2.6" width="2.3" height="7.2" rx="0.6" />
          <rect x="11.6" y="0.6" width="2.3" height="9.2" rx="0.6" opacity="0.95" />
        </svg>
        <Wifi size={13} strokeWidth={2.2} />
        <div
          className={`w-[20px] h-[10px] rounded-[2.8px] border p-[1.3px] flex items-center relative ${
            isLight ? 'border-white/90' : 'border-[#181624]/85'
          }`}
        >
          <div className={`w-full h-full rounded-[1px] ${isLight ? 'bg-white' : 'bg-[#181624]'}`} />
          <span
            className={`absolute -right-[2.5px] top-1/2 -translate-y-1/2 w-[1.5px] h-[3.8px] rounded-r-full ${
              isLight ? 'bg-white/85' : 'bg-[#181624]/80'
            }`}
          />
        </div>
      </div>
    </div>
  );
};

export function useMobileLayout(framed: boolean, chatOpen: boolean) {
  const phone = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const shell = phone.current;
    if (framed || !chatOpen || !viewport || !shell) return;
    // Keep both the composer and the existing dock above the on-screen keyboard.
    const resize = () => {
      if (viewport.scale !== 1) return;
      shell.style.height = viewport.height + 'px';
      shell.style.top = viewport.offsetTop + 'px';
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      shell.style.removeProperty('height');
      shell.style.removeProperty('top');
    };
  }, [framed, chatOpen]);
  const shellCls = framed
    ? 'w-[396px] h-[min(786px,calc(100dvh-96px))] rounded-[46px] student-dusk-phone overflow-hidden'
    : 'w-full max-w-[430px] h-dvh overflow-hidden';

  return { phone, shellCls };
}

export function CampusHeader({ framed, children }: { framed: boolean; children: React.ReactNode }) {
  return (
    <section className="relative h-[194px] w-full shrink-0 overflow-hidden">
      <img
        src={`${STUDENT_ASSET_BASE}/hero-campus-dusk.jpg`}
        alt="校园暮色风光"
        className="absolute inset-0 w-full h-full object-cover object-top select-none"
        draggable={false}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62px] z-10"
        style={{
          background:
            'linear-gradient(180deg, rgba(244,234,243,0) 0%, rgba(244,234,243,0.68) 64%, #F4EAF3 100%)',
        }}
      />

      {framed && (
        <div className="absolute top-0 inset-x-0 z-20">
          <PhoneStatusBar tone="light" />
        </div>
      )}

      {/* Header Bar */}
      <div className={`relative z-20 px-3 flex items-center gap-2 ${framed ? 'pt-[36px]' : 'pt-4'}`}>
        {children}
      </div>
    </section>
  );
}

export function CourseCarousel({ slides, index, select, children }: {
  slides: { id: string; title: string }[];
  index: number;
  select: (index: number) => void;
  children: React.ReactNode;
}) {
  return (
    <section className="relative -mt-[52px] z-10 overflow-hidden pb-1">
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          aria-label="上一课程"
          onClick={() => select((index - 1 + slides.length) % slides.length)}
          className="student-dusk-peek absolute left-0 top-1/2 -translate-y-1/2 w-[31px] h-[112px] rounded-r-[18px] overflow-hidden cursor-pointer hover:w-[35px] transition-all"
        >
          <img
            src={`${STUDENT_ASSET_BASE}/peek-left-flask.png`}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-right select-none"
            draggable={false}
          />
        </button>

        <div className="student-dusk-hero-card w-[79%] min-h-[132px] rounded-[22px] px-4 py-3.5 relative overflow-hidden">
          <img
            src={`${STUDENT_ASSET_BASE}/card-hero-book.png`}
            alt=""
            aria-hidden="true"
            className="student-art-fade-left pointer-events-none select-none absolute right-0 top-0 h-full w-[55%] object-cover object-right"
            draggable={false}
          />

          {children}
        </div>

        <button
          type="button"
          aria-label="下一课程"
          onClick={() => select((index + 1) % slides.length)}
          className="student-dusk-peek absolute right-0 top-1/2 -translate-y-1/2 w-[31px] h-[112px] rounded-l-[18px] overflow-hidden cursor-pointer hover:w-[35px] transition-all"
        >
          <img
            src={`${STUDENT_ASSET_BASE}/peek-right-calendar.png`}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-left select-none"
            draggable={false}
          />
        </button>
      </div>

      <div className="mt-2.5 flex items-center justify-center gap-1.5">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            aria-label={`切换到 ${s.title}`}
            onClick={() => select(idx)}
            className={`rounded-full transition-all cursor-pointer ${
              idx === index ? 'w-[6.5px] h-[6.5px] bg-[#6C4EBE]' : 'w-[5.5px] h-[5.5px] bg-[#D6CCE2]'
            }`}
          />
        ))}
      </div>
    </section>
  );
}

export function MobileAssistantHeader({ framed, onBack }: { framed: boolean; onBack: () => void }) {
  return <>
    {framed && <PhoneStatusBar tone="dark" />}
    <button type="button" aria-label="返回" className="bell-back" onClick={onBack} onPointerDown={event => softPress(event.currentTarget)}>
      <ChevronLeft size={23} strokeWidth={2.3} />
    </button>
  </>;
}

export function ProfileSky() {
  return <>
    <img
      src={`${STUDENT_ASSET_BASE}/profile-sky-header.jpg`}
      alt=""
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 w-full h-[156px] object-cover object-top"
      draggable={false}
    />
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-[76px] h-[82px]"
      style={{
        background:
          'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.68) 54%, rgba(255,255,255,0.96) 86%, #FFFFFF 100%)',
      }}
    />
  </>;
}
