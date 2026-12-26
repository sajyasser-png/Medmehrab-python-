import { forwardRef, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

interface GeminiSparkleIconProps {
  size?: number;
  className?: string;
  variant?: 'gemini' | 'gold' | 'mono';
}

/**
 * Iconic 4-pointed curved Gemini star (+ astroid) SVG
 */
export function GeminiSparkleIcon({
  size = 18,
  className = '',
  variant = 'gemini',
}: GeminiSparkleIconProps) {
  const rawId = useId();
  const gradId = `gemini_grad_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        {variant === 'gemini' && (
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1BA1E3" />
            <stop offset="38%" stopColor="#5489D6" />
            <stop offset="72%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        )}
        {variant === 'gold' && (
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        )}
      </defs>
      <path
        d="M12 1C12.78 7.42 16.58 11.22 23 12C16.58 12.78 12.78 16.58 12 23C11.22 16.58 7.42 12.78 1 12C7.42 11.22 11.22 7.42 12 1Z"
        fill={variant === 'mono' ? 'currentColor' : `url(#${gradId})`}
      />
    </svg>
  );
}

/**
 * Animated inline Gemini writing cursor displayed right at the trailing edge of live streamed text.
 * Supports ref forwarding so ChatPane can measure its exact viewport coordinates before returning home.
 */
export const GeminiWritingCursor = forwardRef<HTMLSpanElement, { className?: string }>(
  function GeminiWritingCursor({ className = '' }, ref) {
    return (
      <span
        ref={ref}
        data-active-gemini-star="true"
        className={`inline-flex items-center justify-center align-middle mx-1 w-[20px] h-[20px] relative select-none pointer-events-none shrink-0 ${className}`}
        aria-label="يكتب الآن"
      >
        <span className="absolute -inset-1 rounded-full bg-sky-400/35 dark:bg-sky-400/40 blur-[4px] gemini-halo-ring" />
        <GeminiSparkleIcon
          size={19}
          variant="gemini"
          className="gemini-cursor-star relative z-10 drop-shadow-[0_0_7px_rgba(56,189,248,0.85)]"
        />
      </span>
    );
  }
);

/**
 * Animated Gemini thinking/drafting banner displayed while waiting for the first token or executing tools.
 * Forwards ref on its primary star so even an early return flies cleanly back to the avatar dock.
 */
export const GeminiDraftingIndicator = forwardRef<
  HTMLSpanElement,
  { statusText?: string }
>(function GeminiDraftingIndicator(
  { statusText = 'جاري صياغة وكتابة الرد لحظياً...' },
  ref
) {
  return (
    <div className="py-2 flex flex-col gap-2.5 select-none" dir="rtl">
      <div className="flex items-center gap-3">
        <span ref={ref} className="relative w-7 h-7 flex items-center justify-center shrink-0">
          <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-sky-400/30 via-indigo-400/30 to-rose-400/30 blur-sm gemini-halo-ring" />
          <GeminiSparkleIcon
            size={21}
            variant="gemini"
            className="gemini-orbit-star relative z-10 drop-shadow-[0_0_8px_rgba(84,137,214,0.5)]"
          />
          <GeminiSparkleIcon
            size={9}
            variant="gemini"
            className="gemini-cursor-star absolute -top-0.5 -right-0.5 z-20"
          />
        </span>
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-bold bg-gradient-to-l from-sky-600 via-indigo-600 to-purple-600 dark:from-sky-300 dark:via-indigo-300 dark:to-purple-300 bg-clip-text text-transparent">
            {statusText}
          </span>
        </div>
      </div>

      {/* Subtle Gemini Shimmer Progress Lines */}
      <div className="space-y-1.5 pr-10 max-w-sm">
        <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden relative gemini-shimmer-track" />
        <div className="h-1.5 w-2/3 rounded-full bg-slate-200/50 dark:bg-slate-800/80 overflow-hidden relative gemini-shimmer-track" />
      </div>
    </div>
  );
});

export interface SparkleFlightCoords {
  messageId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/**
 * Compositor-accelerated return flight overlay:
 * Smoothly curves the Gemini sparkle from its final writing edge back into its origin avatar dock.
 */
export function SparkleReturnFlight({
  flight,
  onComplete,
}: {
  flight: SparkleFlightCoords;
  onComplete: (messageId: string) => void;
}) {
  const nodeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = nodeRef.current;
    if (!el) {
      onComplete(flight.messageId);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof el.animate !== 'function') {
      onComplete(flight.messageId);
      return;
    }

    const dx = flight.toX - flight.fromX;
    const dy = flight.toY - flight.fromY;
    // Calligraphic curved arc lift
    const arcMidX = dx * 0.45 + (dx >= 0 ? 18 : -18);
    const arcMidY = Math.min(0, dy) - 26;

    const anim = el.animate(
      [
        {
          transform: 'translate3d(0px, 0px, 0) scale(1.1) rotate(0deg)',
          opacity: 1,
        },
        {
          transform: `translate3d(${arcMidX}px, ${arcMidY}px, 0) scale(1.28) rotate(170deg)`,
          opacity: 1,
          offset: 0.48,
        },
        {
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.92) rotate(360deg)`,
          opacity: 0.96,
        },
      ],
      {
        duration: 560,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onComplete(flight.messageId);
    };

    anim.onfinish = finishOnce;
    const safetyTimer = setTimeout(finishOnce, 640);

    return () => {
      clearTimeout(safetyTimer);
      anim.cancel();
    };
  }, [flight, onComplete]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={nodeRef}
      style={{
        position: 'fixed',
        left: `${flight.fromX - 10}px`,
        top: `${flight.fromY - 10}px`,
        width: '20px',
        height: '20px',
        zIndex: 9999,
        pointerEvents: 'none',
        willChange: 'transform, opacity',
      }}
      className="flex items-center justify-center"
      aria-hidden="true"
    >
      <span className="absolute -inset-1 rounded-full bg-sky-400/35 blur-[5px]" />
      <GeminiSparkleIcon
        size={18}
        variant="gemini"
        className="relative z-10 drop-shadow-[0_0_8px_rgba(84,137,214,0.8)]"
      />
    </div>,
    document.body
  );
}
