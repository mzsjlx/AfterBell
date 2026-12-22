import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BunnyIcon } from '../assistant/Bunny';

const shapes = {
  home: <path d="M3.7 13c0-2 .7-3.4 2.2-4.6l4.9-3.7a5.2 5.2 0 0 1 6.4 0l4.9 3.7c1.5 1.2 2.2 2.6 2.2 4.6v6.2c0 3.4-1.8 5.3-5.3 5.3h-1.1c-.7 0-1.1-.5-1.1-1.2v-3a2.8 2.8 0 0 0-5.6 0v3c0 .7-.4 1.2-1.1 1.2H9c-3.5 0-5.3-1.9-5.3-5.3Z" />,
  messages: (
    <>
      <path d="M14 3.9c6.8 0 11.2 3.8 11.2 9.6 0 6.1-5.3 10.1-12.4 9.5-2.5-.2-4.4 1.5-7.6 1.4-1.1 0-1.4-.8-.9-1.6 1.2-2 .7-2.8-.2-4.3a9.7 9.7 0 0 1-1.3-5C2.8 7.7 7.2 3.9 14 3.9Z" />
      <path d="M9.7 13.4h.02M14 13.4h.02m4.28 0h.02" strokeWidth="2.65" />
    </>
  ),
  research: (
    <>
      <circle cx="14" cy="14" r="10.7" />
      <path d="m18.9 9.1-2.1 6.3a2.2 2.2 0 0 1-1.4 1.4l-6.3 2.1 2.1-6.3a2.2 2.2 0 0 1 1.4-1.4Z" />
    </>
  ),
  profile: (
    <>
      <circle cx="14" cy="8.4" r="5" />
      <path d="M4.8 21.7c.3-3.3 4-5.3 9.2-5.3s8.9 2 9.2 5.3c.2 2.1-1.3 2.9-3.9 2.9H8.7c-2.6 0-4.1-.8-3.9-2.9Z" />
    </>
  ),
  classes: (
    <>
      <circle cx="10.4" cy="9" r="4.6" />
      <path d="M3 22c0-3.6 3-5.3 7.4-5.3s7.4 1.7 7.4 5.3c0 1.4-1.2 1.9-3 1.9H6c-1.8 0-3-.5-3-1.9Zm16-17a4.2 4.2 0 0 1 0 8.2m2 3.7c2.7.7 4 2.2 4 4.8" />
    </>
  ),
  grading: (
    <>
      <rect x="3.8" y="3.8" width="20.4" height="20.4" rx="6.6" />
      <path d="m9.3 14.4 3.2 3.2 6.2-7.1" />
    </>
  ),
};

type Item = {
  icon: keyof typeof shapes | 'ai';
  label: string;
  active: boolean;
  onClick: () => void;
  unread?: boolean;
};

/**
 * 液态水滴 + 微磁吸底部导航栏（Physics Law 01 Magnetic Snap + Law 05 Liquid Tab）
 * 切换时选中胶囊先向目标方向拉长覆盖起止区间，再在 ~400ms 内弹性收束并伴随微回弹。
 */
export function MobileDock({ role, items }: { role: '教师' | '学生'; items: Item[] }) {
  const count = Math.max(1, items.length);
  const current = Math.max(0, items.findIndex((item) => item.active));
  const prevRef = useRef<number>(current);
  const navRef = useRef<HTMLElement>(null);
  const [transitionRange, setTransitionRange] = useState<{ from: number; to: number; seq: number }>({
    from: current,
    to: current,
    seq: 0,
  });
  const [magnetOffsets, setMagnetOffsets] = useState<Record<number, { x: number; y: number }>>({});

  useEffect(() => {
    if (prevRef.current !== current) {
      setTransitionRange((prev) => ({
        from: prevRef.current,
        to: current,
        seq: prev.seq + 1,
      }));
      prevRef.current = current;
    }
  }, [current]);

  const slotPct = 100 / count;
  const padPct = slotPct * 0.14;
  const baseWidthPct = slotPct - padPct * 2;
  const fromLeft = transitionRange.from * slotPct + padPct;
  const toLeft = transitionRange.to * slotPct + padPct;
  const minLeft = Math.min(fromLeft, toLeft);
  const stretchWidthPct = Math.abs(transitionRange.to - transitionRange.from) * slotPct + baseWidthPct;
  const isMoving = transitionRange.from !== transitionRange.to;

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const nav = navRef.current;
    if (!nav) return;
    const rect = nav.getBoundingClientRect();
    const slotW = rect.width / count;
    const nextOffsets: Record<number, { x: number; y: number }> = {};

    items.forEach((_, idx) => {
      const cx = rect.left + slotW * (idx + 0.5);
      const cy = rect.top + rect.height * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      // 80px 渐进磁吸范围，越近吸力越明显
      if (dist < 72) {
        const pull = Math.pow(1 - dist / 72, 1.45) * 0.16;
        nextOffsets[idx] = {
          x: Math.max(-5, Math.min(5, dx * pull)),
          y: Math.max(-3.5, Math.min(3.5, dy * pull)),
        };
      }
    });
    setMagnetOffsets(nextOffsets);
  };

  return (
    <div className="mobile-dock-inset">
      <nav
        ref={navRef}
        aria-label={role + '端底部导航'}
        className="mobile-dock"
        style={{ ['--dock-count' as string]: count }}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setMagnetOffsets({})}
      >
        {/* 液态水滴选中背景（先拉长跨过两个/多个按钮，再收缩回弹至目标按钮，约 400ms） */}
        <motion.i
          key={`liquid-pill-${transitionRange.seq}`}
          aria-hidden="true"
          className="pointer-events-none absolute top-[8px] bottom-[8px] rounded-[26px]"
          style={{
            background: 'linear-gradient(135deg, #f2eefc 0%, #eae3fb 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.85), 0 4px 12px -6px rgba(92,70,176,0.28)',
          }}
          initial={{
            left: `${fromLeft}%`,
            width: `${baseWidthPct}%`,
            scaleY: 1,
          }}
          animate={
            isMoving
              ? {
                  left: [`${fromLeft}%`, `${minLeft}%`, `${toLeft}%`],
                  width: [`${baseWidthPct}%`, `${stretchWidthPct}%`, `${baseWidthPct}%`],
                  scaleY: [1, 0.86, 1],
                }
              : {
                  left: `${toLeft}%`,
                  width: `${baseWidthPct}%`,
                  scaleY: 1,
                }
          }
          transition={{
            duration: 0.4,
            times: isMoving ? [0, 0.44, 1] : undefined,
            ease: [0.22, 1, 0.36, 1],
          }}
        />

        {items.map(({ icon, label, active, onClick, unread }, idx) => {
          const mag = magnetOffsets[idx] || { x: 0, y: 0 };
          return (
            <button
              key={icon}
              type="button"
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              onClick={onClick}
              className="relative z-10"
            >
              <motion.span
                animate={{
                  x: mag.x,
                  y: active ? mag.y - 1 : mag.y,
                  scale: active ? 1.06 : 1,
                }}
                whileTap={{ scale: 0.84 }}
                transition={{ type: 'spring', stiffness: 480, damping: 28, mass: 0.7 }}
                className="relative block"
              >
                {icon === 'ai' ? (
                  <BunnyIcon size={27} strokeWidth={2.1} />
                ) : (
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 28 28"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.15"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {shapes[icon]}
                  </svg>
                )}
                {unread && !active && (
                  <i className="absolute top-0 -right-0.5 size-1.5 bg-[#ef7763] ring-2 ring-white rounded-full" />
                )}
              </motion.span><small>{label}</small>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
