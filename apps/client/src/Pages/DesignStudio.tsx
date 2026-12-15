import React, { useState, useEffect } from 'react';
import {
  MousePointer2,
  MousePointerClick,
  Hand,
  AppWindow,
  ChevronDown,
  Type,
  MessageCircle,
  Plus,
  Minus,
  Copy,
  Check,
  X,
  ArrowUp,
  CornerDownRight,
  Code2,
  Layers,
  PanelRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { StudioTopBar, type StudioVariant } from '../components/studio/StudioTopBar';
import { AgentZiboPanel, type StudioChatMessage, type StudioThinkingStep } from '../components/studio/AgentZiboPanel';
import { StudioSandboxPreview } from '../components/studio/StudioSandboxPreview';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type CanvasTool = 'select' | 'hand' | 'frame' | 'text' | 'comment';
type DeviceType = 'mobile' | 'tablet' | 'desktop';

const MOCK_REACT_SNIPPET = `import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

export default function MonzoBalanceCard() {
  const [hidden, setHidden] = useState(true);
  return (
    <Card data-zibo-id="balance-card" className="rounded-[20px] bg-[var(--primary)] p-4 text-white">
      <div className="flex items-center justify-between">
        <span className="font-bold">monzo</span>
        <button onClick={() => setHidden(!hidden)}>
          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <p className="mt-2 text-2xl font-bold">{hidden ? '£ ••••' : '£149.51'}</p>
    </Card>
  );
}`;

export const DesignStudio: React.FC = () => {
  const [variant, setVariant] = useState<StudioVariant>('default');
  const [versionName, setVersionName] = useState('Version A');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [device, setDevice] = useState<DeviceType>('mobile');
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [interactMode, setInteractMode] = useState(true);
  const [copiedFrame, setCopiedFrame] = useState(false);
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [showFullZiboPanel, setShowFullZiboPanel] = useState(false);
  const [isCodeOpen, setIsCodeOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [messages, setMessages] = useState<StudioChatMessage[]>([]);
  const [selectedScreenId, setSelectedScreenId] = useState<string | null>('base-screen');
  const [generatedScreens, setGeneratedScreens] = useState<
    Array<{ id: string; variant: StudioVariant; label: string }>
  >([]);
  const [isThinking, setIsThinking] = useState(false);
  const [liveSteps, setLiveSteps] = useState<StudioThinkingStep[]>([]);

  // Keyboard shortcut: 'O' toggles Interact mode when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'o' && selectedScreenId) {
        setInteractMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedScreenId]);

  const runSimulatedThinking = (
    userText: string,
    nextVariant: StudioVariant,
    nextLabel: string,
    reply: string,
    stepTitles: Array<{ title: string; badges?: string[] }>
  ) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', content: userText }]);
    setIsThinking(true);

    const initialSteps: StudioThinkingStep[] = stepTitles.map((s, idx) => ({
      id: `step-${idx}`,
      title: s.title,
      status: 'running',
      badges: s.badges,
    }));

    setLiveSteps([initialSteps[0]]);

    setTimeout(() => {
      setLiveSteps([
        { ...initialSteps[0], status: 'completed' },
        { ...initialSteps[1], status: 'running' },
      ]);
    }, 650);

    setTimeout(() => {
      setLiveSteps([
        { ...initialSteps[0], status: 'completed' },
        { ...initialSteps[1], status: 'completed' },
        { ...initialSteps[2], status: 'running' },
      ]);
    }, 1350);

    setTimeout(() => {
      const doneSteps: StudioThinkingStep[] = initialSteps.map((s) => ({ ...s, status: 'completed' }));
      const newId = `gen-${Date.now()}`;
      setGeneratedScreens((prev) => [
        ...prev,
        { id: newId, variant: nextVariant, label: nextLabel },
      ]);
      setSelectedScreenId(newId);
      setVersionName(nextLabel);
      setIsThinking(false);
      setLiveSteps([]);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: reply,
          thinkingSteps: doneSteps,
          thinkingDuration: 2,
        },
      ]);
    }, 2050);
  };

  const handleQuickAction = (nextVariant: StudioVariant, promptText: string) => {
    const labelMap: Record<StudioVariant, string> = {
      default: 'Dashboard',
      dark: 'Dashboard/Dark Mode',
      material3: 'Dashboard/Material 3',
      'design-system': 'Design System',
      empty: 'Empty Sandbox',
    };
    const replyMap: Record<StudioVariant, string> = {
      dark: 'Generated Dark Mode variation while preserving your coral brand accent and card hierarchy.',
      'design-system': 'Extracted your color palette, Inter typography scale, and custom-styled shadcn primitives into a live Design System frame.',
      material3: 'Redesigned the screen using Material 3 tonal surfaces (#F3EDF7 / #6750A4) while keeping your layout structure.',
      default: 'Restored Version A.',
      empty: 'Cleared the Sandbox frame.',
    };

    runSimulatedThinking(promptText, nextVariant, labelMap[nextVariant], replyMap[nextVariant], [
      { title: 'Extracting brand tokens & layout hierarchy', badges: ['#FF4F40', 'Inter'] },
      { title: 'Checking UX library & compliance rules', badges: ['Fintech', 'WCAG AA'] },
      { title: 'Styling custom shadcn/ui primitives for Sandbox' },
    ]);
  };

  const handleSendMessage = (text: string) => {
    const lower = text.toLowerCase();
    let nextVariant = variant;
    let nextLabel = versionName;
    let reply = `Updated the screen for "${text}" using your extracted brand tokens.`;

    if (lower.includes('dark')) {
      nextVariant = 'dark';
      nextLabel = 'Version B · Dark Mode';
      reply = 'Switched the screen to Dark Mode while preserving your brand palette.';
    } else if (lower.includes('material')) {
      nextVariant = 'material3';
      nextLabel = 'Version C · Material 3';
      reply = 'Applied Material 3 tonal tokens and surfaces.';
    } else if (lower.includes('design system') || lower.includes('token')) {
      nextVariant = 'design-system';
      nextLabel = 'Design System';
      reply = 'Generated your visual Design System sheet with colors, typography, and custom-styled components.';
    }

    runSimulatedThinking(text, nextVariant, nextLabel, reply, [
      { title: 'Analyzing prompt & active screen' },
      { title: 'Pulling patterns from Cognitive UX Library', badges: ['UX Patterns'] },
      { title: 'Applying custom-styled React updates' },
    ]);
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inlinePrompt.trim();
    if (!trimmed || isThinking) return;
    handleSendMessage(trimmed);
    setInlinePrompt('');
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(MOCK_REACT_SNIPPET).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyFrame = () => {
    navigator.clipboard?.writeText(MOCK_REACT_SNIPPET).catch(() => {});
    setCopiedFrame(true);
    setTimeout(() => setCopiedFrame(false), 1500);
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#141414] font-['Inter',sans-serif] text-white select-none"
      style={{
        backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* Top Bar */}
      <StudioTopBar
        versionName={versionName}
        onSelectVersion={(v, label) => {
          setVariant(v);
          setVersionName(label);
        }}
        onToggleMenu={() => setIsMenuOpen((v) => !v)}
        onToggleCode={() => setIsCodeOpen((v) => !v)}
        isCodeOpen={isCodeOpen}
      />

      {/* Optional Full Agent Zibo Drawer (toggled from bottom-right button) */}
      {showFullZiboPanel && (
        <AgentZiboPanel
          messages={messages}
          isThinking={isThinking}
          liveSteps={liveSteps}
          onSendMessage={handleSendMessage}
          onQuickAction={handleQuickAction}
          isCollapsed={false}
          onToggleCollapse={() => setShowFullZiboPanel(false)}
        />
      )}

      {/* Center Canvas Stage — clicking empty canvas deselects active screen */}
      <main
        onClick={() => setSelectedScreenId(null)}
        className={`flex h-full w-full items-center justify-center ${
          activeTool === 'hand' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        <div
          className="relative flex items-start gap-8 transition-transform duration-150"
          style={{ transform: `scale(${zoom})` }}
        >
          {[
            { id: 'base-screen', variant, label: 'Dashboard' },
            ...generatedScreens,
          ].map((screen) => {
            const isSelected = selectedScreenId === screen.id;
            return (
              <div
                key={screen.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedScreenId(screen.id);
                }}
                className="relative flex items-start gap-5"
              >
                <div className="flex flex-col items-center">
                  <StudioSandboxPreview
                    variant={screen.variant}
                    device={device}
                    title={screen.label}
                    isSelected={isSelected}
                    onUploadClick={() => {
                      setVariant('default');
                      setVersionName('Version A');
                    }}
                  />

                  {/* Mini floating Interact + Copy pill — ONLY shown when this screen is selected */}
                  {isSelected && (
                    <TooltipProvider delayDuration={120}>
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative mt-4 flex flex-col items-center"
                      >
                        <div className="flex h-[38px] items-center gap-[5px] rounded-[8px] border border-[#282828] bg-[#1A1A1A] p-[5px] shadow-xl">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={() => setInteractMode((v) => !v)}
                                className={`flex h-[26px] w-[26px] items-center justify-center rounded-[4px] transition-colors ${
                                  interactMode ? 'bg-[#272727] text-white' : 'text-[#A3A3A3] hover:text-white'
                                }`}
                              >
                                <MousePointerClick className="h-[16px] w-[16px]" strokeWidth={1.75} />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent
                              side="bottom"
                              sideOffset={8}
                              className="flex items-center gap-[5px] rounded-[5px] border border-[#222222] bg-[#101010] px-[7px] py-[4px] text-[12px] leading-[15px] text-white shadow-lg"
                            >
                              <span>{interactMode ? 'Interact' : 'Select'}</span>
                              <span className="text-[#868686]">O</span>
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={handleCopyFrame}
                                className="flex h-[26px] w-[26px] items-center justify-center rounded-[4px] text-white transition-colors hover:bg-[#272727]"
                              >
                                {copiedFrame ? (
                                  <Check className="h-[15px] w-[15px] text-emerald-400" />
                                ) : (
                                  <Copy className="h-[15px] w-[15px]" strokeWidth={1.75} />
                                )}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent
                              side="bottom"
                              sideOffset={8}
                              className="flex items-center gap-[5px] rounded-[5px] border border-[#222222] bg-[#101010] px-[7px] py-[4px] text-[12px] leading-[15px] text-white shadow-lg"
                            >
                              <span>{copiedFrame ? 'Copied' : 'Copy'}</span>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    </TooltipProvider>
                  )}
                </div>

                {/* Floating "Ask zibo for changes.." Popover — ONLY shown when this screen is selected */}
                {isSelected && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-6 flex w-[278px] flex-col items-start gap-[8px]"
                  >
                    <form
                      onSubmit={handleInlineSubmit}
                      className="relative flex h-[42px] w-full items-center rounded-[9px] bg-[#1B1B1B] pl-[12px] pr-[42px]"
                      style={{ boxShadow: '0px 4px 7.4px rgba(0, 0, 0, 0.25)' }}
                    >
                      <input
                        type="text"
                        value={inlinePrompt}
                        onChange={(e) => setInlinePrompt(e.target.value)}
                        placeholder="Ask zibo for changes.."
                        className="w-full bg-transparent text-[14px] leading-[17px] tracking-[-0.02em] text-white placeholder:text-[#868686] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isThinking || !inlinePrompt.trim()}
                        className="absolute right-[9px] top-[9px] flex h-[24px] w-[24px] items-center justify-center rounded-full text-[#1A1A1A] transition-transform hover:scale-105 disabled:opacity-45"
                        style={{
                          background: 'linear-gradient(142.66deg, #FFFFFF 5.13%, #C6C6C6 94.87%)',
                          boxShadow: 'inset 0.375px 0.375px 0.375px rgba(99, 99, 99, 0.56)',
                        }}
                      >
                        <ArrowUp className="h-[13px] w-[13px]" strokeWidth={2.25} />
                      </button>
                    </form>

                    {!isThinking ? (
                      <div className="flex flex-col items-start gap-[7px]">
                        <button
                          onClick={() => handleSendMessage('Change tone of voice')}
                          className="flex h-[36px] items-center gap-[10px] rounded-full border border-[rgba(53,53,53,0.3)] bg-[#1B1B1B] px-[12px] text-[14px] tracking-[-0.24px] text-white/80 transition-colors hover:border-[#3A3A3A] hover:text-white"
                        >
                          <CornerDownRight className="h-[15px] w-[15px] text-[#999999]" strokeWidth={1.75} />
                          <span>Change tone of voice</span>
                        </button>
                        <button
                          onClick={() => handleQuickAction('dark', 'Generate dark mode variation')}
                          className="flex h-[36px] items-center gap-[10px] rounded-full border border-[rgba(53,53,53,0.3)] bg-[#1B1B1B] px-[12px] text-[14px] tracking-[-0.24px] text-white/80 transition-colors hover:border-[#3A3A3A] hover:text-white"
                        >
                          <CornerDownRight className="h-[15px] w-[15px] text-[#999999]" strokeWidth={1.75} />
                          <span>Generate dark mode variation</span>
                        </button>
                      </div>
                    ) : (
                      <div className="w-full space-y-1.5 pt-1">
                        {liveSteps.map((s) => (
                          <div key={s.id} className="flex items-center gap-2 text-[12px]">
                            {s.status === 'running' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A3A3A3]" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                            <span className={s.status === 'running' ? 'text-white' : 'text-[#868686]'}>
                              {s.title}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Side-by-side Cursor-Drawing Skeleton Frame while Zibo is generating */}
          {isThinking && (
            <StudioSandboxPreview
              variant={variant}
              device={device}
              isGenerating={true}
            />
          )}
        </div>
      </main>

      {/* Bottom Floating Toolbar (328px x 45px from Figma CSS 298) */}
      <div className="fixed bottom-[34px] left-1/2 z-30 flex h-[45px] -translate-x-1/2 items-center gap-[12px] rounded-[10px] border border-[#282828] bg-[#1A1A1A] py-[5px] pl-[5px] pr-[8px] shadow-2xl">
        <button
          onClick={() => setActiveTool('select')}
          title="Select"
          className={`flex h-[33px] w-[33px] items-center justify-center rounded-[4px] transition-colors ${
            activeTool === 'select' ? 'bg-white text-[#1A1A1A]' : 'text-white hover:bg-[#252525]'
          }`}
        >
          <MousePointer2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          onClick={() => setActiveTool('hand')}
          title="Pan Canvas"
          className={`flex h-[33px] w-[33px] items-center justify-center rounded-[4px] transition-colors ${
            activeTool === 'hand' ? 'bg-white text-[#1A1A1A]' : 'text-white hover:bg-[#252525]'
          }`}
        >
          <Hand className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        {/* Frame + Device Dropdown */}
        <div className="relative flex items-center">
          <button
            onClick={() => {
              setActiveTool('frame');
              setDeviceMenuOpen((v) => !v);
            }}
            title="Device Frame"
            className={`flex h-[33px] items-center gap-0.5 rounded-[4px] px-1.5 transition-colors ${
              activeTool === 'frame' ? 'bg-white text-[#1A1A1A]' : 'text-white hover:bg-[#252525]'
            }`}
          >
            <AppWindow className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <ChevronDown className="h-[14px] w-[14px] text-[#868686]" />
          </button>

          {deviceMenuOpen && (
            <div className="absolute bottom-[46px] left-0 w-[140px] rounded-[10px] border border-[#282828] bg-[#181818] p-1.5 shadow-2xl">
              {(['mobile', 'tablet', 'desktop'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => {
                    setDevice(d);
                    setDeviceMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[12px] capitalize ${
                    device === d ? 'bg-[#282828] text-white' : 'text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
                  }`}
                >
                  <span>{d}</span>
                  {device === d && <Check className="h-3 w-3" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => setActiveTool('text')}
          title="Text"
          className={`flex h-[33px] w-[33px] items-center justify-center rounded-[4px] transition-colors ${
            activeTool === 'text' ? 'bg-white text-[#1A1A1A]' : 'text-white hover:bg-[#252525]'
          }`}
        >
          <Type className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          onClick={() => setActiveTool('comment')}
          title="Comment Pin"
          className={`flex h-[33px] w-[33px] items-center justify-center rounded-[4px] transition-colors ${
            activeTool === 'comment' ? 'bg-white text-[#1A1A1A]' : 'text-white hover:bg-[#252525]'
          }`}
        >
          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        {/* Divider */}
        <div className="h-[28px] w-[1px] bg-[#282828]" />

        {/* Canvas / Code mode toggle (60px x 28px from Figma CSS) */}
        <div className="flex h-[28px] w-[60px] items-center justify-between rounded-[4px] bg-[#1F1F1F] p-[2px]">
          <button
            onClick={() => setIsCodeOpen(false)}
            title="Design View"
            className={`flex h-[24px] w-[24px] items-center justify-center rounded-[2px] transition-colors ${
              !isCodeOpen ? 'bg-[#1A1A1A] text-white' : 'text-[#585858] hover:text-white'
            }`}
          >
            <Layers className="h-[14px] w-[14px]" strokeWidth={1.75} />
          </button>
          <button
            onClick={() => setIsCodeOpen(true)}
            title="Code View"
            className={`flex h-[24px] w-[24px] items-center justify-center rounded-[2px] transition-colors ${
              isCodeOpen ? 'bg-[#1A1A1A] text-white' : 'text-[#585858] hover:text-white'
            }`}
          >
            <Code2 className="h-[14px] w-[14px]" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Bottom Left Zoom Pill (moved to bottom-left per Figma CSS 298) */}
      <div className="fixed bottom-[39px] left-[28px] z-30 flex h-[35px] w-[109px] items-center justify-between rounded-[8px] bg-[#1A1A1A] px-[14px] shadow-xl">
        <button
          onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
          title="Zoom in"
          className="flex h-full items-center justify-center text-white transition-opacity hover:opacity-75"
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2} />
        </button>
        <div className="h-full w-[1px] bg-[#282828]" />
        <button
          onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
          title="Zoom out"
          className="flex h-full items-center justify-center text-white transition-opacity hover:opacity-75"
        >
          <Minus className="h-[15px] w-[15px]" strokeWidth={2} />
        </button>
      </div>

      {/* Bottom Right Circular Button (40x40px #1A1A1A) — toggles full Agent Zibo panel */}
      <button
        onClick={() => setShowFullZiboPanel((v) => !v)}
        title="Toggle full Agent Zibo chat"
        className={`fixed bottom-[37px] right-[28px] z-30 flex h-[40px] w-[40px] items-center justify-center rounded-full shadow-xl transition-colors ${
          showFullZiboPanel ? 'bg-white text-[#141414]' : 'bg-[#1A1A1A] text-white hover:bg-[#242424]'
        }`}
      >
        <PanelRight className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>

      {/* Left Menu Drawer */}
      {isMenuOpen && (
        <div className="fixed inset-y-0 left-0 z-40 w-[300px] border-r border-[#282828] bg-[#161616] p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold">Studio Workspace</h3>
            <button onClick={() => setIsMenuOpen(false)} className="text-[#868686] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-4 text-[11px] font-medium uppercase tracking-wider text-[#666]">Saved Design Systems</p>
          <div className="mt-2 space-y-2">
            <button
              onClick={() => {
                setVariant('design-system');
                setVersionName('Design System');
                setIsMenuOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-[10px] border border-[#282828] bg-[#1C1C1C] p-3 text-left hover:border-[#3A3A3A]"
            >
              <div>
                <p className="text-[13px] font-medium text-white">Monzo Consumer System</p>
                <p className="text-[11px] text-[#868686]">Coral · Inter · 20px radius</p>
              </div>
              <div className="flex -space-x-1">
                <span className="h-4 w-4 rounded-full bg-[#FF4F40]" />
                <span className="h-4 w-4 rounded-full bg-[#F6B84C]" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Right Export Code Drawer */}
      {isCodeOpen && (
        <div className="fixed bottom-[19px] right-[28px] top-[74px] z-40 flex w-[400px] flex-col rounded-[15px] border border-[#282828] bg-[#181818] p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#282828] pb-3">
            <span className="text-[14px] font-medium">React + Custom shadcn Code</span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1.5 rounded-full bg-[#242424] px-3 py-1 text-[12px] text-white hover:bg-[#2E2E2E]"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
              <button onClick={() => setIsCodeOpen(false)} className="text-[#868686] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <pre className="mt-3 flex-1 overflow-auto rounded-[10px] bg-[#121212] p-3 font-mono text-[12px] leading-relaxed text-[#D4D4D4]">
            <code>{MOCK_REACT_SNIPPET}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
