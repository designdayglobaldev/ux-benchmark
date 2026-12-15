import { useParams, useNavigate } from "react-router-dom";
import { useAppDetails, type ScreenType } from "@/hooks/useAppDetails";
import { useApps } from "@/hooks/useApps";
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect, useRef } from "react";
import RevolutLogo from "@/assets/Revolut_logo.png";
import { Skeleton } from "@/components/ui/skeleton";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { InteractiveFlowModal } from "@/components/InteractiveFlowModal";
import { ScreenActionOverlay } from "@/components/ScreenActionOverlay";
import { useUpgradeModal } from "@/contexts/UpgradeContext";
import { Lock } from "lucide-react";
import { useSEO } from "@/hooks/useSEO";
import DOMPurify from "dompurify";

interface Flow {
    id: string;
    name: string;
    screens: ScreenType[];
}

export function AppFlows() {
    const { slug } = useParams<{ slug: string }>();
    const navigate = useNavigate();
    const { data: appData, isLoading } = useAppDetails(slug || '');
    const { user } = useAuth();
    const { openUpgradeModal } = useUpgradeModal();
    const { data: rawAllApps } = useApps();
    const allApps = !user && rawAllApps ? rawAllApps.slice(0, 4) : rawAllApps;

    const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
    const [isInteractiveModalOpen, setIsInteractiveModalOpen] = useState(false);

    useSEO({
        title: appData ? `${appData.name} Flows` : 'Loading Flows...',
        description: appData?.description || 'Explore the various flows and interactions of this application.',
        image: appData?.appThumbnail || appData?.appLogo
    });

    // Calculate previous and next apps for navigation
    let prevAppSlug: string | null = null;
    let nextAppSlug: string | null = null;
    if (allApps && slug) {
        const currentIndex = allApps.findIndex(app => app.slug === slug);
        if (currentIndex > 0) prevAppSlug = allApps[currentIndex - 1].slug;
        if (currentIndex !== -1 && currentIndex < allApps.length - 1) nextAppSlug = allApps[currentIndex + 1].slug;
    }

    useEffect(() => {
        window.scrollTo(0, 0);
        setActiveFlowId(null);
    }, [slug]);

    // Group screens into flows
    const flows: Flow[] = [];
    if (appData?.screens) {
        const flowMap = new Map<string, Flow>();
        appData.screens.forEach(screen => {
            if (screen.flow) {
                if (!flowMap.has(screen.flow.id)) {
                    flowMap.set(screen.flow.id, {
                        id: screen.flow.id,
                        name: screen.flow.name,
                        screens: []
                    });
                }
                flowMap.get(screen.flow.id)!.screens.push(screen);
            }
        });
        flows.push(...Array.from(flowMap.values()));

        if (appData.appFlows) {
            flows.sort((a, b) => {
                const seqA = appData.appFlows?.find((af: any) => af.flowId === a.id)?.sequence ?? 999999;
                const seqB = appData.appFlows?.find((af: any) => af.flowId === b.id)?.sequence ?? 999999;
                return seqA - seqB;
            });
        }
    }

    // Sort flows by screenNo inside each flow
    flows.forEach(flow => {
        flow.screens.sort((a: any, b: any) => (a.screenNo || 0) - (b.screenNo || 0));
    });

    useEffect(() => {
        if (flows.length > 0 && !activeFlowId) {
            setActiveFlowId(flows[0].id);
        }
    }, [flows, activeFlowId]);

    const [modalFlow, setModalFlow] = useState<Flow | null>(null);
    const flowSectionRefs = useRef<Map<string, HTMLElement>>(new Map());
    const isClickScrollingRef = useRef(false);
    const sidebarItemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

    // Scroll-spy listener to accurately detect which flow section is in the viewport
    useEffect(() => {
        if (flows.length === 0) return;

        const handleScroll = () => {
            if (isClickScrollingRef.current) return;

            const scrollY = window.scrollY;
            const threshold = scrollY + 180; // Top offset accounting for navbar & header

            let currentFlowId = flows[0].id;

            // Check if user has scrolled to the very bottom of the page
            if (window.innerHeight + scrollY >= document.documentElement.scrollHeight - 50) {
                currentFlowId = flows[flows.length - 1].id;
            } else {
                for (const flow of flows) {
                    const el = flowSectionRefs.current.get(flow.id);
                    if (el) {
                        const top = el.offsetTop;
                        if (threshold >= top) {
                            currentFlowId = flow.id;
                        }
                    }
                }
            }

            setActiveFlowId((prev) => {
                if (prev !== currentFlowId) {
                    // Auto-scroll the sidebar if active item overflows sidebar container
                    const btn = sidebarItemRefs.current.get(currentFlowId);
                    if (btn) {
                        btn.scrollIntoView({ block: "nearest", behavior: "smooth" });
                    }
                    return currentFlowId;
                }
                return prev;
            });
        };

        window.addEventListener("scroll", handleScroll, { passive: true });
        handleScroll(); // Initial check

        return () => {
            window.removeEventListener("scroll", handleScroll);
        };
    }, [flows]);

    const handleFlowClick = (flowId: string) => {
        setActiveFlowId(flowId);
        const targetEl = flowSectionRefs.current.get(flowId);
        if (targetEl) {
            isClickScrollingRef.current = true;
            const navOffset = 100;
            const elementPosition = targetEl.getBoundingClientRect().top + window.scrollY;
            window.scrollTo({
                top: Math.max(0, elementPosition - navOffset),
                behavior: "smooth"
            });
            setTimeout(() => {
                isClickScrollingRef.current = false;
            }, 600);
        }
    };

    if (isLoading) {
        return (
            <main className="flex-1 w-full bg-black relative flex flex-col items-center">
                <div className="w-full max-w-[1400px] px-4 sm:px-8 xl:px-4 py-8">
                    <Skeleton className="h-6 w-64 mb-12" />
                    <Skeleton className="h-20 w-20 rounded-2xl mb-6" />
                    <Skeleton className="h-10 w-96 mb-4" />
                    <Skeleton className="h-6 w-1/2 mb-12" />
                    <div className="flex gap-8">
                        <Skeleton className="w-[280px] h-[600px] rounded-xl" />
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <Skeleton className="h-[500px] rounded-xl" />
                            <Skeleton className="h-[500px] rounded-xl" />
                            <Skeleton className="h-[500px] rounded-xl" />
                        </div>
                    </div>
                </div>
            </main>
        );
    }

    return (
        <main className="flex-1 w-full bg-black relative flex flex-col items-center pb-32">
            <div className="w-full max-w-[1400px] px-4 sm:px-8 xl:px-4 pt-8">
                
                {/* Breadcrumbs & Navigation */}
                <div className="flex items-center justify-between mb-[60px]">
                    <div className="flex items-center gap-2 font-['Inter'] text-[13px] text-[#5E5E5E]">
                        <span className="cursor-pointer hover:text-white transition-colors" onClick={() => navigate("/")}>Library</span>
                        <span>{'>'}</span>
                        <span className="cursor-pointer hover:text-white transition-colors" onClick={() => navigate("/")}>Apps</span>
                        <span>{'>'}</span>
                        <span className="cursor-pointer hover:text-white transition-colors" onClick={() => navigate(`/app/${slug}`)}>{appData?.name || 'App'}</span>
                        <span>{'>'}</span>
                        <span className="text-white font-medium">Flows</span>
                    </div>

                    <div className="flex items-center gap-3">
                        <button 
                            disabled={!prevAppSlug}
                            onClick={() => prevAppSlug && navigate(`/app/${prevAppSlug}/flows`)}
                            className={`flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[#323232] bg-transparent text-[13px] font-['Inter'] transition-colors ${prevAppSlug ? 'text-[#878787] hover:text-white hover:border-[#5E5E5E] cursor-pointer' : 'text-[#444] opacity-50 cursor-not-allowed'}`}
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                            Prev
                        </button>
                        <button 
                            disabled={!nextAppSlug}
                            onClick={() => nextAppSlug && navigate(`/app/${nextAppSlug}/flows`)}
                            className={`flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[#323232] bg-transparent text-[13px] font-['Inter'] transition-colors ${nextAppSlug ? 'text-[#878787] hover:text-white hover:border-[#5E5E5E] cursor-pointer' : 'text-[#444] opacity-50 cursor-not-allowed'}`}
                        >
                            Next
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                        </button>
                        <button 
                            onClick={() => navigate(`/app/${slug}/screens`)}
                            className="flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#0099FF] hover:bg-[#0088EE] text-white text-[13px] font-['Inter'] font-medium transition-colors shadow-sm cursor-pointer ml-1"
                        >
                            <span>Start Exploring</span>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                        </button>
                    </div>
                </div>

                {/* App Header Info */}
                <div className="flex flex-col mb-12">
                    <div className="flex items-center gap-6">
                        <img
                            src={appData?.appLogo || RevolutLogo}
                            alt={`${appData?.name || 'App'} Logo`}
                            className="w-[80px] h-[80px] rounded-[20px]"
                        />
                        <div className="flex flex-col">
                            <h1 className="font-['Inter'] font-medium text-[32px] sm:text-[40px] leading-none tracking-[-0.03em] text-white m-0">
                                {appData?.name || 'App Name'}
                            </h1>
                            <p className="mt-[10px] font-['Inter'] font-normal text-[14px] sm:text-[16px] leading-none text-[#5E5E5E] m-0">
                                {appData?.description || 'App description goes here'}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Metadata Row */}
                <div className="flex flex-wrap items-start justify-between w-full gap-x-6 gap-y-6 mb-16 border-t border-b border-[#2B2B29] py-6">
                    <div className="flex flex-col gap-[8px] min-w-[110px] shrink-0">
                        <span className="font-['Inter'] font-medium text-[11px] leading-none tracking-[0.12em] text-[#5E5E5E] uppercase">Category</span>
                        <span className="font-['Inter'] font-normal text-[13px] leading-snug text-white">{appData?.category?.title || appData?.tags?.[0] || 'Finance'}</span>
                    </div>

                    <div className="hidden lg:block w-[1px] h-[36px] bg-[#2B2B29] self-center"></div>

                    <div className="flex flex-col gap-[8px] min-w-[100px] shrink-0">
                        <span className="font-['Inter'] font-medium text-[11px] leading-none tracking-[0.12em] text-[#5E5E5E] uppercase">Platform</span>
                        <span className="font-['Inter'] font-normal text-[13px] leading-snug text-white">{(appData?.platform && appData.platform.length > 0) ? appData.platform.join(' · ') : 'iOS · Android'}</span>
                    </div>

                    <div className="hidden lg:block w-[1px] h-[36px] bg-[#2B2B29] self-center"></div>

                    <div className="flex flex-col gap-[8px] min-w-[100px] shrink-0">
                        <span className="font-['Inter'] font-medium text-[11px] leading-none tracking-[0.12em] text-[#5E5E5E] uppercase">Market</span>
                        <span className="font-['Inter'] font-normal text-[13px] leading-snug text-white">{(appData?.market && appData.market.length > 0) ? appData.market.join(' · ') : 'Worldwide'}</span>
                    </div>

                    <div className="hidden lg:block w-[1px] h-[36px] bg-[#2B2B29] self-center"></div>

                    <div className="flex flex-col gap-[8px] flex-1 min-w-[200px] max-w-full md:max-w-[420px]">
                        <span className="font-['Inter'] font-medium text-[11px] leading-none tracking-[0.12em] text-[#5E5E5E] uppercase">Target User</span>
                        <span className="font-['Inter'] font-normal text-[13px] leading-relaxed text-white break-words">{appData?.targetAudience || 'Busy urban, on the go'}</span>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex flex-col lg:flex-row gap-8 lg:gap-16 w-full lg:items-start">
                    
                    {/* Left Sticky Sidebar with Dynamic Scroll-Spy Highlight */}
                    <div className="w-full lg:w-[280px] shrink-0 flex flex-col gap-4 lg:sticky lg:top-20 z-20">
                        <div className="bg-[#1C1C1C] rounded-xl p-2 flex flex-col max-h-[calc(100vh-120px)] overflow-y-auto custom-scrollbar">
                            <div className="flex flex-col gap-1">
                                {flows.map(flow => (
                                    <button
                                        key={flow.id}
                                        ref={(el) => {
                                            if (el) sidebarItemRefs.current.set(flow.id, el);
                                            else sidebarItemRefs.current.delete(flow.id);
                                        }}
                                        onClick={() => handleFlowClick(flow.id)}
                                        className={`w-full text-left px-4 py-3 rounded-lg font-['Inter'] text-[14px] transition-colors cursor-pointer ${
                                            activeFlowId === flow.id 
                                                ? 'bg-[#323232] text-white font-medium shadow-sm' 
                                                : 'text-[#878787] hover:bg-[#2B2B29] hover:text-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="truncate">{flow.name}</span>
                                            <span className="text-[11px] text-[#555] font-normal ml-2">
                                                {flow.screens.length}
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            {flows.length === 0 && (
                                <div className="text-[#5E5E5E] text-sm p-4 text-center">No flows found for this app.</div>
                            )}
                        </div>
                    </div>

                    {/* Right Content: All Flows Sequentially Rendered */}
                    <div className="flex-1 flex flex-col min-w-0 gap-20">
                        {flows.map((flow, flowIndex) => (
                            <section
                                key={flow.id}
                                id={`flow-${flow.id}`}
                                data-flow-id={flow.id}
                                ref={(el) => {
                                    if (el) flowSectionRefs.current.set(flow.id, el);
                                    else flowSectionRefs.current.delete(flow.id);
                                }}
                                className="flex flex-col scroll-mt-24"
                            >
                                {/* Flow Title & Interactive Flow Action */}
                                <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/5">
                                    <div className="flex items-center gap-3">
                                        <span className="text-[12px] font-mono text-[#555] tracking-wider uppercase">
                                            {String(flowIndex + 1).padStart(2, '0')}
                                        </span>
                                        <h2 className="font-['Inter'] font-bold text-[24px] sm:text-[28px] text-white tracking-tight">
                                            {flow.name}
                                        </h2>
                                    </div>
                                    <button 
                                        onClick={() => {
                                            setModalFlow(flow);
                                            setIsInteractiveModalOpen(true);
                                        }}
                                        className="flex items-center gap-2 bg-[#2B2B29] hover:bg-[#323232] text-white text-[13px] px-4 py-2 rounded-full transition-colors cursor-pointer"
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                                        interactive flow
                                    </button>
                                </div>

                                <p className="font-['Inter'] text-[14px] text-[#878787] mb-8 max-w-[800px] leading-relaxed">
                                    Screens for the {flow.name} flow ({flow.screens.length} screens). Use the interactive flow button to view them in the inspector.
                                </p>

                                 {/* Flow Screens Grid */}
                                 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-12">
                                     {flow.screens.map((screen) => {
                                         const isLocked = Boolean(screen.isLocked);
                                         return (
                                             <div key={screen.id} className="flex flex-col relative group">
                                                 <div 
                                                     onClick={() => {
                                                         if (isLocked) {
                                                             openUpgradeModal();
                                                         }
                                                     }}
                                                     className={`w-full aspect-[230/500] relative overflow-hidden rounded-[24px] bg-[#121212] border transition-all ${
                                                         isLocked 
                                                             ? "border-[#222222] cursor-pointer" 
                                                             : "border-[#222222] group-hover:border-[#383838]"
                                                     }`}
                                                 >
                                                     <OptimizedImage 
                                                         src={screen.imageUrl} 
                                                         alt={screen.name}
                                                         optimizationWidth={450}
                                                         className={`w-full h-full object-cover transition-all duration-300 ${
                                                             isLocked ? "filter blur-[12px] opacity-75 scale-105" : ""
                                                         }`}
                                                     />

                                                     {/* Top-Right Hover Action Overlay (only when unlocked) */}
                                                     {!isLocked && (
                                                         <ScreenActionOverlay 
                                                             screenId={screen.id}
                                                             imageUrl={screen.imageUrl}
                                                             screenName={screen.name}
                                                             appName={appData?.name}
                                                         />
                                                     )}

                                                     {/* Blurred Padlock Overlay when locked */}
                                                     {isLocked ? (
                                                         <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40">
                                                             <button
                                                                 type="button"
                                                                 onClick={(e) => {
                                                                     e.stopPropagation();
                                                                     openUpgradeModal();
                                                                 }}
                                                                 className="group/lockBtn relative z-30 flex items-center justify-center rounded-full bg-[#181818]/95 hover:bg-[#222222] border border-white/20 hover:border-white/40 shadow-[0_4px_20px_rgba(0,0,0,0.6),0_0_20px_rgba(168,85,247,0.2)] transition-all duration-300 h-11 w-11 hover:w-auto px-0 hover:px-4 cursor-pointer"
                                                             >
                                                                 <Lock className="w-4 h-4 text-white shrink-0" />
                                                                 <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/lockBtn:max-w-[120px] group-hover/lockBtn:opacity-100 group-hover/lockBtn:ml-2 transition-all duration-300 text-[13px] font-medium text-white">
                                                                     Unlock screen
                                                                 </span>
                                                             </button>
                                                         </div>
                                                     ) : (
                                                         /* Hover Overlay when unlocked */
                                                         <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center p-4 z-10">
                                                             <div className="bg-[#1C1C1C] rounded-[16px] p-5 shadow-2xl flex flex-col gap-3 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300 w-full">
                                                                 <span className="text-[10px] font-bold tracking-wider text-[#5E5E5E] uppercase">UX ANALYSIS</span>
                                                                 {screen.uxAnalysis ? (
                                                                     <div 
                                                                         className="text-[13px] text-white leading-relaxed line-clamp-4 [&>p]:m-0"
                                                                         dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(screen.uxAnalysis) }} 
                                                                     />
                                                                 ) : (
                                                                     <p className="text-[13px] text-white leading-relaxed line-clamp-4">
                                                                         Detailed UX analysis for this screen is available in the inspector view.
                                                                     </p>
                                                                 )}
                                                                 <button 
                                                                     onClick={() => navigate(`/app/${slug}/screens/${screen.slug}`)}
                                                                     className="mt-2 bg-[#0099FF] text-white text-[12px] font-medium py-2 px-3 rounded-full hover:bg-[#0088EE] transition-colors w-full flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                                                                 >
                                                                     Inspect Details
                                                                     <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>
                                                                 </button>
                                                             </div>
                                                         </div>
                                                     )}
                                                 </div>
                                             </div>
                                         );
                                     })}
                                 </div>
                            </section>
                        ))}
                    </div>

                </div>
            </div>

            <InteractiveFlowModal 
                isOpen={isInteractiveModalOpen}
                onClose={() => {
                    setIsInteractiveModalOpen(false);
                    setModalFlow(null);
                }}
                flow={modalFlow || flows.find(f => f.id === activeFlowId) || flows[0]}
            />
        </main>
    );
}
