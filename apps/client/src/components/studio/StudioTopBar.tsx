import React, { useState } from 'react';
import { Menu, Check, ChevronDown } from 'lucide-react';

export type StudioVariant = 'default' | 'dark' | 'material3' | 'design-system' | 'empty';

interface StudioTopBarProps {
  versionName: string;
  onSelectVersion: (variant: StudioVariant, label: string) => void;
  onToggleMenu: () => void;
  onToggleCode: () => void;
  isCodeOpen: boolean;
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  versionName,
  onSelectVersion,
  onToggleMenu,
  onToggleCode,
  isCodeOpen,
}) => {
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  return (
    <>
      {/* Top & Bottom subtle gradient fades from Figma CSS (298) */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[38px]"
        style={{ background: 'linear-gradient(180deg, #141414 0%, rgba(20, 20, 20, 0) 100%)' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[38px]"
        style={{ background: 'linear-gradient(0deg, #141414 0%, rgba(20, 20, 20, 0) 100%)' }}
      />

      {/* Top Left: Combined #181818 rounded-[8px] Menu + Version A card */}
      <div className="fixed left-[28px] top-[28px] z-30">
        <div className="flex h-[44px] items-center gap-[13px] rounded-[8px] bg-[#181818] px-[14px]">
          <button
            onClick={onToggleMenu}
            title="Projects & Design Systems"
            className="flex items-center justify-center text-white transition-opacity hover:opacity-75"
          >
            <Menu className="h-[20px] w-[20px]" strokeWidth={1.75} />
          </button>

          <button
            onClick={() => setVersionMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 font-['Inter',sans-serif] text-[18px] font-medium leading-[18px] text-white transition-opacity hover:opacity-85"
          >
            <span>{versionName}</span>
            <ChevronDown className="h-4 w-4 text-[#868686]" />
          </button>
        </div>

        {versionMenuOpen && (
          <div className="absolute left-0 top-[52px] z-40 w-[210px] rounded-[12px] border border-[#282828] bg-[#181818] p-1.5 shadow-2xl">
            {[
              { variant: 'default' as const, label: 'Version A' },
              { variant: 'dark' as const, label: 'Version B · Dark Mode' },
              { variant: 'material3' as const, label: 'Version C · Material 3' },
              { variant: 'design-system' as const, label: 'Design System' },
              { variant: 'empty' as const, label: 'Empty Sandbox' },
            ].map((item) => (
              <button
                key={item.variant}
                onClick={() => {
                  onSelectVersion(item.variant, item.label);
                  setVersionMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13px] text-[#E3E3E3] transition-colors hover:bg-[#242424]"
              >
                <span>{item.label}</span>
                {versionName === item.label && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top Right: Export Code + Share + Avatar */}
      <div className="fixed right-[28px] top-[28px] z-30 flex items-center gap-[9px]">
        <button
          onClick={onToggleCode}
          className={`flex h-[36px] items-center justify-center rounded-[26px] px-[16px] font-['Inter',sans-serif] text-[14px] font-medium leading-[17px] transition-colors ${
            isCodeOpen ? 'bg-white text-[#141414]' : 'bg-[#181818] text-white hover:bg-[#222222]'
          }`}
        >
          Export Code
        </button>

        <button
          onClick={handleShare}
          className="flex h-[36px] min-w-[71px] items-center justify-center gap-1.5 rounded-[26px] bg-[#181818] px-[16px] font-['Inter',sans-serif] text-[14px] font-medium leading-[17px] text-white transition-colors hover:bg-[#222222]"
        >
          {copiedShare ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <span>Share</span>
          )}
        </button>

        <div
          title="Workspace Member"
          className="flex h-[36px] w-[36px] items-center justify-center rounded-full font-['Inter',sans-serif] text-[14px] font-medium leading-[17px] text-[#E08F3E]"
          style={{ background: 'rgba(224, 143, 62, 0.2)' }}
        >
          J
        </div>
      </div>
    </>
  );
};
