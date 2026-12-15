import React, { useState } from 'react';
import { Eye, EyeOff, Plus, Search, Gift, CreditCard, MoreHorizontal, Home, TrendingUp, Sparkles, ArrowLeftRight, HelpCircle, Upload } from 'lucide-react';
import type { StudioVariant } from './StudioTopBar';

interface StudioSandboxPreviewProps {
  variant: StudioVariant;
  device: 'mobile' | 'tablet' | 'desktop';
  title?: string;
  isSelected?: boolean;
  isGenerating?: boolean;
  onUploadClick?: () => void;
}

export const StudioSandboxPreview: React.FC<StudioSandboxPreviewProps> = ({
  variant,
  device,
  title,
  isSelected = false,
  isGenerating = false,
  onUploadClick,
}) => {
  const [balanceHidden, setBalanceHidden] = useState(false);

  const frameWidth = device === 'mobile' ? 'w-[280px]' : device === 'tablet' ? 'w-[440px]' : 'w-[680px]';

  return (
    <div className="flex flex-col items-start gap-[6px]">
      <style>{`
        @keyframes ziboSheenSweep {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100%); }
        }
        @keyframes ziboCursorDraw {
          0%   { transform: translate(28px, 34px); }
          22%  { transform: translate(205px, 64px); }
          45%  { transform: translate(42px, 165px); }
          68%  { transform: translate(210px, 255px); }
          88%  { transform: translate(70px, 410px); }
          100% { transform: translate(195px, 495px); }
        }
        @keyframes ziboBlockReveal {
          0% { opacity: 0.15; transform: scaleX(0.92); }
          100% { opacity: 1; transform: scaleX(1); }
        }
      `}</style>

      {/* Frame 2147231564: Generating.. pill OR Dashboard label + Zibo mini badge */}
      <div className="flex w-full items-center justify-between">
        {isGenerating ? (
          <div
            className="flex h-[15px] items-center gap-[4px] rounded-[4px] py-[3px] pl-[3px] pr-[6px]"
            style={{ background: 'linear-gradient(152.64deg, #BC117B 11.24%, #DF6818 82.95%)' }}
          >
            <span className="flex h-[9px] w-[9px] items-center justify-center gap-[1.5px] rounded-full bg-white">
              <span className="h-[3px] w-[1.5px] rounded-full bg-[#292929]" />
              <span className="h-[3px] w-[1.5px] rounded-full bg-[#292929]" />
            </span>
            <span
              className="font-['Inter',sans-serif] text-[9px] font-normal leading-[11px]"
              style={{
                background: 'linear-gradient(90deg, #FFFFFF 0%, rgba(255, 255, 255, 0.49) 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Generating..
            </span>
          </div>
        ) : (
          <>
            <span className="font-['Inter',sans-serif] text-[12px] font-normal leading-[15px] text-[#868686]">
              {title || (variant === 'design-system' ? 'Design System' : 'Dashboard')}
            </span>
            <span
              className="flex h-[15px] w-[15px] items-center justify-center rounded-[4px]"
              style={{ background: 'linear-gradient(152.64deg, #BC117B 11.24%, #DF6818 82.95%)' }}
              title="Powered by Agent Zibo"
            >
              <span className="flex h-[9px] w-[9px] items-center justify-center gap-[1.5px] rounded-full bg-white">
                <span className="h-[3px] w-[1.5px] rounded-full bg-[#292929]" />
                <span className="h-[3px] w-[1.5px] rounded-full bg-[#292929]" />
              </span>
            </span>
          </>
        )}
      </div>

      {/* Outer Sandbox frame — selection border hugs ONLY the screen frame, never the title */}
      <div
        className={`${frameWidth} relative overflow-hidden rounded-[6px] bg-[#252424] shadow-2xl transition-all duration-200 ${
          isSelected
            ? 'ring-[1.5px] ring-[#3B82F6]'
            : 'border border-[rgba(73,73,73,0.28)] hover:border-white/25'
        }`}
      >
        {isGenerating ? (
          /* Cursor-Drawing Skeleton State (Figma 2147231559) */
          <div className="relative h-[540px] w-full overflow-hidden rounded-[4px] bg-[#19191B] p-3.5">
            {/* Wireframe skeleton blocks revealed sequentially as cursor draws */}
            <div className="space-y-3">
              {/* Top bar skeleton */}
              <div
                className="flex items-center justify-between"
                style={{ animation: 'ziboBlockReveal 0.45s ease-out 0.1s both' }}
              >
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full border border-white/15 bg-white/5" />
                  <div className="h-3 w-16 rounded-full bg-white/10" />
                </div>
                <div className="h-6 w-16 rounded-full border border-white/10 bg-white/5" />
              </div>

              {/* Hero Balance Card skeleton */}
              <div
                className="rounded-xl border border-dashed border-[#DF6818]/50 bg-white/[0.04] p-3"
                style={{ animation: 'ziboBlockReveal 0.45s ease-out 0.45s both' }}
              >
                <div className="flex items-center justify-between">
                  <div className="h-3 w-14 rounded bg-white/15" />
                  <div className="h-4 w-20 rounded bg-white/20" />
                </div>
                <div className="mt-4 flex gap-2">
                  <div className="h-6 w-20 rounded-full bg-white/10" />
                  <div className="h-6 w-14 rounded-full bg-white/10" />
                </div>
              </div>

              {/* Secondary Card skeleton */}
              <div
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                style={{ animation: 'ziboBlockReveal 0.45s ease-out 0.85s both' }}
              >
                <div className="h-2.5 w-16 rounded bg-white/10" />
                <div className="mt-3 space-y-2.5">
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-lg bg-white/10" />
                        <div className="space-y-1">
                          <div className="h-2.5 w-24 rounded bg-white/15" />
                          <div className="h-2 w-16 rounded bg-white/10" />
                        </div>
                      </div>
                      <div className="h-2.5 w-8 rounded bg-white/15" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Pill Nav skeleton */}
              <div
                className="mt-12 flex items-center justify-around rounded-full border border-white/10 bg-white/[0.04] px-3 py-2.5"
                style={{ animation: 'ziboBlockReveal 0.45s ease-out 1.35s both' }}
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-4 w-4 rounded-full bg-white/15" />
                ))}
              </div>
            </div>

            {/* Iridescent sweep overlay from Figma CSS (169.41deg) */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(169.41deg, rgba(238, 215, 241, 0.01) 0.54%, rgba(238, 215, 241, 0.38) 50%, rgba(255, 146, 74, 0) 99.46%)',
                animation: 'ziboSheenSweep 1.8s ease-in-out infinite',
              }}
            />

            {/* Animated Multiplayer "Zibo" Drawing Cursor */}
            <div
              className="pointer-events-none absolute left-0 top-0 z-20 flex items-start gap-1"
              style={{ animation: 'ziboCursorDraw 2s ease-in-out infinite' }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M1.5 1.5L6.2 14L8.4 8.6L13.8 6.4L1.5 1.5Z"
                  fill="#DF6818"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                className="mt-2.5 rounded-full px-1.5 py-0.5 text-[9px] font-medium text-white shadow-lg"
                style={{ background: 'linear-gradient(152.64deg, #BC117B 11.24%, #DF6818 82.95%)' }}
              >
                Zibo
              </span>
            </div>
          </div>
        ) : variant === 'empty' ? (
          <div
            onClick={onUploadClick}
            className="flex h-[540px] cursor-pointer flex-col items-center justify-center rounded-[4px] bg-[#1E1E1E] px-6 text-center transition-colors hover:bg-[#232323]"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#2A2A2A] text-[#E3E3E3]">
              <Upload className="h-4 w-4" />
            </div>
            <p className="font-['Inter',sans-serif] text-[14px] font-medium leading-[17px] text-[#E3E3E3]">
              Upload your screen
            </p>
            <p className="mt-[9px] max-w-[180px] font-['Inter',sans-serif] text-[12px] leading-[15px] text-[#949494]">
              Drag &amp; Drop or directly paste with cmd + V
            </p>
          </div>
        ) : variant === 'design-system' ? (
          <div className="h-[540px] overflow-y-auto rounded-[4px] bg-[#FAF8F5] p-4 text-[#111827]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Extracted Design System
            </p>
            <h3 className="mt-0.5 text-[16px] font-bold">Monzo Consumer Tokens</h3>

            {/* Swatches */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[
                { name: 'Coral', hex: '#FF4F40' },
                { name: 'Amber', hex: '#F6B84C' },
                { name: 'Cream', hex: '#FAF8F5' },
                { name: 'Navy', hex: '#14233C' },
              ].map((c) => (
                <div key={c.name} className="rounded-lg border border-black/5 bg-white p-1.5">
                  <div className="h-8 w-full rounded-md" style={{ background: c.hex }} />
                  <p className="mt-1 text-[10px] font-semibold">{c.name}</p>
                  <p className="text-[9px] text-[#6B7280]">{c.hex}</p>
                </div>
              ))}
            </div>

            {/* Typography */}
            <div className="mt-4 rounded-xl border border-black/5 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-[#6B7280]">Typography · Inter</p>
              <p className="mt-1 text-[20px] font-bold tracking-tight">£1,042.16</p>
              <p className="text-[13px] font-semibold text-[#111827]">Section Heading · 13px SemiBold</p>
              <p className="text-[11px] text-[#6B7280]">Body &amp; secondary metadata · 11px Regular</p>
            </div>

            {/* Custom-Styled shadcn Primitives */}
            <div className="mt-4 rounded-xl border border-black/5 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-[#6B7280]">Custom-Styled Components</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className="rounded-full bg-[#FF4F40] px-3.5 py-1.5 text-[11px] font-semibold text-white">
                  Primary Pill
                </button>
                <button className="rounded-full bg-[#14233C] px-3.5 py-1.5 text-[11px] font-semibold text-white">
                  Add Money
                </button>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                  +14.93
                </span>
              </div>
              <div className="mt-3 flex gap-1.5">
                {['•', '•', '•', '•'].map((d, i) => (
                  <div
                    key={i}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] text-sm font-bold"
                  >
                    {d}
                  </div>
                ))}
                <span className="self-center pl-1 text-[10px] text-[#6B7280]">InputOTP (PIN)</span>
              </div>
            </div>
          </div>
        ) : (
          /* Monzo-style Mobile Preview (Default / Dark / Material 3) */
          <div
            className={`relative flex h-[540px] flex-col overflow-hidden rounded-[4px] transition-colors ${
              variant === 'dark'
                ? 'bg-[#0F1115] text-white'
                : variant === 'material3'
                  ? 'bg-[#F3EDF7] text-[#1D1B20]'
                  : 'bg-[#FAF8F5] text-[#111827]'
            }`}
          >
            {/* Status Bar + Top Header */}
            <div
              className="px-3.5 pb-4 pt-3"
              style={{
                background:
                  variant === 'dark'
                    ? 'linear-gradient(180deg, #2A1918 0%, #0F1115 100%)'
                    : variant === 'material3'
                      ? 'linear-gradient(180deg, #EADDFF 0%, #F3EDF7 100%)'
                      : 'linear-gradient(180deg, #F4B97A 0%, #F58F6A 55%, #FAF8F5 100%)',
              }}
            >
              <div className="mb-2.5 flex items-center justify-between text-[10px] font-semibold opacity-80">
                <span>9:41</span>
                <span>5G · 100%</span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#B4F056] text-[10px] font-bold text-[#14233C]">
                    AQ
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/30 text-[11px] backdrop-blur-sm">
                    ✦
                  </span>
                </div>
                <div className="flex items-center gap-1.5 rounded-full bg-white/25 px-2.5 py-1 backdrop-blur-sm">
                  <Gift className="h-3.5 w-3.5" />
                  <Search className="h-3.5 w-3.5" />
                  <Plus className="h-3.5 w-3.5" />
                </div>
              </div>

              {/* Stacked Cards */}
              <div className="mt-3 space-y-1.5">
                <div
                  className={`flex items-center justify-between rounded-xl px-3 py-2 shadow-sm ${
                    variant === 'dark'
                      ? 'bg-[#1D222B] text-white'
                      : variant === 'material3'
                        ? 'bg-[#FFFFFF] text-[#1D1B20]'
                        : 'bg-white text-[#111827]'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-bold text-[#FF4F40]">monzo</p>
                    <p className="text-[8px] uppercase tracking-wider opacity-50">Joint</p>
                  </div>
                  <p className="text-[14px] font-bold">
                    {balanceHidden ? '£ ••••' : '£1,042.16'}
                  </p>
                </div>

                <div
                  className={`rounded-xl p-3 text-white shadow-md ${
                    variant === 'material3' ? 'bg-[#6750A4]' : 'bg-[#FF4F40]'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <span className="text-[12px] font-bold">monzo</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[15px] font-bold">
                        {balanceHidden ? '£ ••••' : '£149.51'}
                      </span>
                      <button
                        onClick={() => setBalanceHidden((v) => !v)}
                        title="Toggle privacy balance mask"
                        className="rounded-full bg-black/20 p-1 hover:bg-black/30"
                      >
                        {balanceHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                  <p className="text-right text-[9px] text-white/75">Balance</p>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="flex gap-1.5">
                      <span className="flex items-center gap-1 rounded-full bg-black/25 px-2 py-1 text-[9px] font-medium">
                        <Plus className="h-2.5 w-2.5" /> Add money
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-black/25 px-2 py-1 text-[9px] font-medium">
                        <CreditCard className="h-2.5 w-2.5" /> Card
                      </span>
                    </div>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/25">
                      <MoreHorizontal className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Activity Section */}
            <div className="flex-1 px-3.5 pt-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold">Activity</span>
                <MoreHorizontal className="h-3.5 w-3.5 opacity-50" />
              </div>

              <div
                className={`space-y-2.5 rounded-xl p-2.5 ${
                  variant === 'dark' ? 'bg-[#171A21]' : 'bg-white'
                }`}
              >
                {[
                  { title: 'Spending Block enabled', sub: 'Tap to find out more', amt: '', badge: 'M', bg: 'bg-emerald-500' },
                  { title: 'Extra plan', sub: 'Monzo with extra toppings', amt: '3.00', badge: 'M', bg: 'bg-[#FF4F40]' },
                  { title: 'For Anthropic', sub: 'Instant transfer', amt: '+14.93', badge: 'A', bg: 'bg-lime-500', pos: true },
                ].map((row) => (
                  <div key={row.title} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold text-white ${row.bg}`}>
                        {row.badge}
                      </span>
                      <div>
                        <p className="text-[10px] font-semibold leading-tight">{row.title}</p>
                        <p className="text-[9px] opacity-55">{row.sub}</p>
                      </div>
                    </div>
                    {row.amt && (
                      <span className={`text-[10px] font-semibold ${row.pos ? 'text-emerald-500' : ''}`}>
                        {row.amt}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Floating Bottom Pill Nav */}
            <div className="px-3 pb-2.5 pt-1">
              <div
                className={`flex items-center justify-around rounded-full px-2 py-1.5 shadow-lg ${
                  variant === 'dark' ? 'bg-[#1D222B] text-white/70' : 'bg-white/90 text-[#111827]'
                }`}
              >
                {[
                  { icon: Home, label: 'Home', active: true },
                  { icon: TrendingUp, label: 'Trends' },
                  { icon: Sparkles, label: 'Extra' },
                  { icon: ArrowLeftRight, label: 'Payments' },
                  { icon: HelpCircle, label: 'Help' },
                ].map((tab) => (
                  <div
                    key={tab.label}
                    className={`flex flex-col items-center gap-0.5 rounded-full px-2 py-0.5 text-[8px] font-medium ${
                      tab.active ? 'text-[#3B82F6]' : 'opacity-60'
                    }`}
                  >
                    <tab.icon className="h-3 w-3" />
                    <span>{tab.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
