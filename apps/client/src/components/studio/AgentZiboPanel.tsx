import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  CornerDownRight,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
} from 'lucide-react';
import type { StudioVariant } from './StudioTopBar';

export interface StudioThinkingStep {
  id: string;
  title: string;
  status: 'running' | 'completed' | 'error';
  badges?: string[];
}

export interface StudioChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinkingSteps?: StudioThinkingStep[];
  thinkingDuration?: number;
}

interface AgentZiboPanelProps {
  messages: StudioChatMessage[];
  isThinking: boolean;
  liveSteps: StudioThinkingStep[];
  onSendMessage: (text: string) => void;
  onQuickAction: (variant: StudioVariant, promptText: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

const SUGGESTIONS: Array<{ label: string; variant: StudioVariant }> = [
  { label: 'Generate dark mode variation', variant: 'dark' },
  { label: 'Create a design system out of this', variant: 'design-system' },
  { label: 'Redesign this screen with material 3 system', variant: 'material3' },
];

const ZiboGradientLogo: React.FC<{ size?: number; gradId: string }> = ({ size = 64, gradId }) => (
  <svg width={size} height={size * 0.97} viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id={gradId} x1="0" y1="0" x2="23" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#A3E635" />
        <stop offset="30%" stopColor="#FACC15" />
        <stop offset="55%" stopColor="#FB7185" />
        <stop offset="80%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
    </defs>
    <path
      d="M12.04 0.107422C15.8473 -0.563839 19.4781 1.97891 20.1494 5.78613L20.6211 8.46094L22.4766 17.2256C23.1424 20.3706 20.0139 22.9763 17.041 21.7529L14.166 20.5703C12.939 20.0654 11.5938 19.92 10.2871 20.1504L9.16016 20.3486C5.35305 21.0199 1.72224 18.4779 1.05078 14.6709L0.107422 9.31934C-0.563742 5.51217 1.97896 1.88127 5.78613 1.20996L12.04 0.107422ZM8.0127 8.05566C7.8539 7.15535 6.99506 6.55414 6.09473 6.71289C5.19442 6.87169 4.5932 7.73053 4.75195 8.63086L5.55371 13.1748C5.71245 14.0751 6.57045 14.6762 7.4707 14.5176C8.37097 14.3588 8.97206 13.5008 8.81348 12.6006L8.0127 8.05566ZM14.5693 6.93066C14.4105 6.03035 13.5517 5.42914 12.6514 5.58789C11.7511 5.74669 11.1498 6.60553 11.3086 7.50586L12.1104 12.0498C12.2691 12.9501 13.1271 13.5512 14.0273 13.3926C14.9276 13.2338 15.5287 12.3758 15.3701 11.4756L14.5693 6.93066Z"
      fill={`url(#${gradId})`}
    />
  </svg>
);

const ZiboThinkingBlock: React.FC<{
  steps: StudioThinkingStep[];
  running: boolean;
  durationSeconds?: number;
  gradId: string;
}> = ({ steps, running, durationSeconds = 2, gradId }) => {
  const [open, setOpen] = useState(running);

  useEffect(() => {
    if (running) setOpen(true);
  }, [running]);

  return (
    <div className="w-full py-1">
      {/* Single-layer header: Zibo icon + shimmer title + collapse chevron */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 text-left transition-opacity hover:opacity-90"
      >
        <div
          className="shrink-0"
          style={{ filter: 'drop-shadow(0px 3px 8px rgba(44, 188, 237, 0.22))' }}
        >
          <ZiboGradientLogo size={18} gradId={gradId} />
        </div>
        {running ? (
          <span className="zibo-thinking-shimmer font-['Inter',sans-serif] text-[14px] font-normal tracking-[-0.01em]">
            Zibo is thinking...
          </span>
        ) : (
          <span className="font-['Inter',sans-serif] text-[13px] font-normal text-[#868686]">
            Thought for {durationSeconds}s
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#737373] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Single flat chain of steps — no second header, no purple gradient */}
      {open && steps.length > 0 && (
        <div className="ml-[9px] mt-2.5 space-y-2 border-l border-[#282828] pl-3.5">
          {steps.map((step) => (
            <div key={step.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                {step.status === 'running' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#A3A3A3]" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                <span
                  className={`text-[12px] leading-[16px] ${
                    step.status === 'running' ? 'text-white' : 'text-[#A3A3A3]'
                  }`}
                >
                  {step.title}
                </span>
              </div>
              {step.badges && step.badges.length > 0 && (
                <div className="ml-[22px] flex flex-wrap gap-1">
                  {step.badges.map((b) => (
                    <span
                      key={b}
                      className="rounded-md border border-[#2A2A2A] bg-[#1C1C1C] px-1.5 py-0.5 text-[10px] text-[#9A9A9A]"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AgentZiboPanel: React.FC<AgentZiboPanelProps> = ({
  messages,
  isThinking,
  liveSteps,
  onSendMessage,
  onQuickAction,
  isCollapsed,
  onToggleCollapse,
}) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isThinking, liveSteps]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;
    onSendMessage(trimmed);
    setInput('');
  };

  if (isCollapsed) {
    return (
      <button
        onClick={onToggleCollapse}
        className="fixed left-[28px] top-[74px] z-30 flex items-center gap-2.5 rounded-[15px] border border-[#282828] bg-[#181818] px-4 py-3 text-white shadow-xl transition-colors hover:bg-[#1f1f1f]"
      >
        <ZiboGradientLogo size={18} gradId="ziboMiniGrad" />
        <span className="font-['Inter',sans-serif] text-[14px] font-medium">Agent Zibo</span>
        <Maximize2 className="ml-1 h-3.5 w-3.5 text-[#868686]" />
      </button>
    );
  }

  return (
    <aside className="fixed bottom-[19px] left-[28px] top-[74px] z-30 flex w-[363px] flex-col rounded-[15px] border border-[#282828] bg-[#181818]">
      <style>{`
        @keyframes ziboTextShimmer {
          0% { background-position: 120% 0; }
          100% { background-position: -120% 0; }
        }
        .zibo-thinking-shimmer {
          background: linear-gradient(90deg, #525252 0%, #525252 30%, #FFFFFF 50%, #525252 70%, #525252 100%);
          background-size: 240% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: ziboTextShimmer 2.2s ease-in-out infinite;
        }
      `}</style>

      {/* Collapse/expand corner button */}
      <button
        onClick={onToggleCollapse}
        title="Collapse panel"
        className="absolute right-[13px] top-[13px] z-10 flex h-[24px] w-[24px] items-center justify-center rounded-md text-[#868686] transition-colors hover:bg-[#222222] hover:text-white"
      >
        <Minimize2 className="h-[15px] w-[15px]" strokeWidth={1.75} />
      </button>

      {/* Center Content: Empty greeting or Chat messages */}
      {messages.length === 0 && !isThinking ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 pb-8 pt-10">
          <div
            className="mb-[25px] flex h-[64px] w-[66px] items-center justify-center"
            style={{
              filter:
                'drop-shadow(0px 28px 11px rgba(44, 188, 237, 0.01)) drop-shadow(0px 16px 9px rgba(44, 188, 237, 0.05)) drop-shadow(0px 7px 7px rgba(44, 188, 237, 0.09)) drop-shadow(0px 2px 4px rgba(44, 188, 237, 0.1))',
            }}
          >
            <ZiboGradientLogo size={64} gradId="ziboHeroGrad" />
          </div>

          <h2 className="font-['Inter',sans-serif] text-[18px] font-medium leading-[18px] text-white">
            Hi, I’m Agent Zibo
          </h2>
          <p className="mt-[6px] font-['Inter',sans-serif] text-[14px] font-medium leading-[17px] tracking-[-0.02em] text-[#868686]">
            What do you want me to do today?
          </p>
        </div>
      ) : (
        <div ref={scrollRef} className="flex-1 space-y-3.5 overflow-y-auto px-[14px] pb-4 pt-11">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {msg.role === 'assistant' && msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                <div className="mb-1.5 w-full">
                  <ZiboThinkingBlock
                    steps={msg.thinkingSteps}
                    running={false}
                    durationSeconds={msg.thinkingDuration ?? 2}
                    gradId={`ziboDone-${msg.id}`}
                  />
                </div>
              )}
              {msg.role === 'user' ? (
                <div className="max-w-[86%] rounded-[16px] bg-[#242424] px-3.5 py-2 text-[13px] leading-[19px] text-white">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full px-0.5 text-[13.5px] leading-[20px] text-[#E5E5E5]">
                  {msg.content}
                </div>
              )}
            </div>
          ))}

          {/* Single-layer live thinking block */}
          {isThinking && (
            <ZiboThinkingBlock steps={liveSteps} running={true} gradId="ziboLiveThink" />
          )}
        </div>
      )}

      {/* Suggestion Pills */}
      <div className="flex flex-col items-start gap-[7px] px-[13.5px] pb-[13px]">
        {SUGGESTIONS.map((item) => (
          <button
            key={item.label}
            disabled={isThinking}
            onClick={() => onQuickAction(item.variant, item.label)}
            className="flex h-[36px] max-w-full items-center gap-[10px] rounded-full border border-[rgba(53,53,53,0.3)] bg-[#161616] px-[12px] text-left text-[14px] font-normal leading-[16px] tracking-[-0.24px] text-white/80 transition-colors hover:border-[#3A3A3A] hover:bg-[#1E1E1E] hover:text-white disabled:opacity-45"
          >
            <CornerDownRight className="h-[15px] w-[15px] shrink-0 text-[#999999]" strokeWidth={1.75} />
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Prompt Input Box */}
      <form
        onSubmit={handleSubmit}
        className="mx-[13.5px] mb-[13px] flex h-[106px] flex-col justify-between rounded-[12px] border border-[rgba(53,53,53,0.3)] bg-[#151515] p-[11px]"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Ask me anything"
          rows={2}
          className="w-full resize-none bg-transparent text-[14px] leading-[18px] tracking-[-0.24px] text-white placeholder:text-white/60 focus:outline-none"
        />

        <div className="flex items-center justify-between">
          <button
            type="button"
            title="Attach screen or reference"
            className="flex h-[32px] w-[32px] items-center justify-center rounded-[17px] text-[#E3E3E3] transition-colors hover:bg-[#242424]"
          >
            <Plus className="h-[16px] w-[16px]" strokeWidth={2} />
          </button>

          <button
            type="submit"
            disabled={isThinking || !input.trim()}
            title="Send prompt"
            className="flex h-[32px] w-[32px] items-center justify-center rounded-[28px] text-[#1A1A1A] transition-transform hover:scale-105 active:scale-95 disabled:opacity-45"
            style={{
              background: 'linear-gradient(142.66deg, #FFFFFF 5.13%, #C6C6C6 94.87%)',
              boxShadow: 'inset 0.5px 0.5px 0.5px rgba(99, 99, 99, 0.56)',
            }}
          >
            <ArrowUp className="h-[16px] w-[16px]" strokeWidth={2.25} />
          </button>
        </div>
      </form>
    </aside>
  );
};
