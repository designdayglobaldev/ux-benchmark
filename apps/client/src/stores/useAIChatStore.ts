import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ChatTurn, AssistantTurnPayload } from "../types/ai-chat.types";
import { defaultDemoData } from "../components/AIResearchResults";
import { invalidateBillingStatus } from "../hooks/queries/useBillingStatus";
import { authFetch } from "../utils/api";

export interface ChatSessionMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

interface AIChatState {
  // 1. Session Registry (Sidebar single source of truth)
  sessions: ChatSessionMeta[];
  activeSessionId: string | null;

  // 2. Chat Threads: Map of sessionId -> ChatTurn[] (Instant in-memory access)
  threads: Record<string, ChatTurn[]>;

  // 3. Global Loading & Streaming State
  isLoading: boolean;
  activeAbortController: AbortController | null;

  // 4. Actions
  setActiveSession: (sessionId: string | null) => void;
  fetchSessions: (userId?: string) => Promise<void>;
  loadSessionTurns: (sessionId: string) => Promise<void>;
  createAndSendPrompt: (prompt: string, navigate: (path: string) => void, userId?: string) => Promise<void>;
  sendFollowUp: (prompt: string, userId?: string) => Promise<void>;
  abortCurrentTurn: () => void;
  deleteSession: (sessionId: string) => Promise<void>;
  clearActiveSession: () => void;
  resetStore: () => void;
}

function buildStreamErrorMessage(status: number, serverMsg?: string): string {
  if (serverMsg) return serverMsg;
  if (status === 401) return "Please sign in to continue using AI Workspace.";
  if (status === 402) return "You don't have enough credits to run this request. Please upgrade or top up your plan.";
  if (status === 429) return "You're sending requests too quickly. Please wait a moment and try again.";
  return "Something went wrong while generating a response. Please try again.";
}

export const useAIChatStore = create<AIChatState>()(
  persist(
    (set, get) => ({
      sessions: [],
      activeSessionId: null,
      threads: {},
      isLoading: false,
      activeAbortController: null,

      setActiveSession: (sessionId) => {
        if (get().activeSessionId === sessionId) return;
        set({ activeSessionId: sessionId });
        if (sessionId) {
          get().loadSessionTurns(sessionId);
        }
      },

      clearActiveSession: () => {
        if (get().activeSessionId === null) return;
        set({ activeSessionId: null });
      },

      resetStore: () => {
        const controller = get().activeAbortController;
        if (controller) controller.abort();
        set({
          sessions: [],
          activeSessionId: null,
          threads: {},
          isLoading: false,
          activeAbortController: null,
        });
      },

      abortCurrentTurn: () => {
        const { activeAbortController, activeSessionId } = get();
        if (activeAbortController) {
          activeAbortController.abort();
        }
        set((state) => {
          const currentThread = activeSessionId ? state.threads[activeSessionId] || [] : [];
          return {
            activeAbortController: null,
            isLoading: false,
            threads: activeSessionId
              ? {
                  ...state.threads,
                  [activeSessionId]: currentThread.map((t) =>
                    t.isStreaming ? { ...t, isStreaming: false } : t
                  ),
                }
              : state.threads,
          };
        });
      },

      // 1. Load User Sessions for Sidebar
      fetchSessions: async (userId) => {
        try {
          const path = userId ? `/ai/sessions?userId=${encodeURIComponent(userId)}` : `/ai/sessions`;
          const res = await authFetch(path);
          if (!res.ok) throw new Error("Failed to load sessions");
          const sessionsData: ChatSessionMeta[] = await res.json();

          // Deduplicate sessions by ID and clean up any identical titles
          const seen = new Set<string>();
          const uniqueSessions = sessionsData.filter((s) => {
            if (seen.has(s.id)) return false;
            seen.add(s.id);
            return true;
          });

          set((state) => {
            // Keep any active optimistic session if it has not yet arrived in server response
            const serverIds = new Set(uniqueSessions.map((s) => s.id));
            const pendingOptimistic = state.sessions.filter(
              (s) =>
                !serverIds.has(s.id) &&
                s.id === state.activeSessionId &&
                s.id !== "demo-kyc-benchmark-revolut-cashapp"
            );
            return {
              sessions: [
                ...pendingOptimistic,
                ...uniqueSessions.filter((s) => s.id !== "demo-kyc-benchmark-revolut-cashapp"),
              ],
            };
          });
        } catch (err) {
          console.warn("[AIChatStore] fetchSessions error:", err);
        }
      },

      // 2. Load turns for a specific session (reads from Redis/DB via API)
      loadSessionTurns: async (sessionId) => {
        if (sessionId === "demo-kyc-benchmark-revolut-cashapp") {
          if (!get().threads[sessionId] || get().threads[sessionId].length === 0) {
            set((state) => ({
              threads: {
                ...state.threads,
                [sessionId]: [
                  {
                    id: "demo-user-turn-1",
                    role: "user",
                    content: "Why do Revolut and Cash App convert 3x more KYC onboarding than traditional banking apps?",
                    createdAt: new Date().toISOString(),
                  },
                  {
                    id: "demo-assistant-turn-1",
                    role: "assistant",
                    content: defaultDemoData.introText,
                    data: defaultDemoData,
                    createdAt: new Date().toISOString(),
                    isStreaming: false,
                  },
                ],
              },
            }));
          }
          return;
        }

        const existingTurns = get().threads[sessionId];
        if (existingTurns && existingTurns.length > 0) return;

        try {
          const res = await authFetch(`/ai/sessions/${sessionId}`);
          if (!res.ok) {
            if (res.status === 404) return;
            throw new Error("Failed to load session details");
          }

          const sessionData = await res.json();
          const rawMessages = sessionData.messages || [];

          const serverTurns: ChatTurn[] = rawMessages.map((msg: any) => {
            if (msg.role === "USER") {
              return {
                id: msg.id,
                role: "user",
                content: msg.content,
                createdAt: msg.createdAt,
              };
            }
            const meta = msg.metadata || {};
            const turnData: AssistantTurnPayload = {
              introText: msg.content,
              sections: Array.isArray(meta) ? meta : meta.sections || [],
              apps: meta.apps || [],
              comparisonFlows: meta.comparisonFlows || [],
              uxInsights: meta.uxInsights || "",
              suggestedFollowUps: meta.suggestedFollowUps || [],
              thoughtSteps: meta.thoughtSteps || [],
              thoughtDurationSeconds: meta.thoughtDurationSeconds,
            };
            return {
              id: msg.id,
              role: "assistant",
              content: msg.content,
              data: turnData,
              messageId: msg.id,
              rating: msg.feedbacks?.[0]?.rating,
              createdAt: msg.createdAt,
            };
          });

          set((state) => ({
            threads: {
              ...state.threads,
              [sessionId]: serverTurns,
            },
          }));
        } catch (err) {
          console.warn("[AIChatStore] loadSessionTurns error:", err);
        }
      },

      // 3. Create Session and Stream First Prompt (Real-time SSE token typing)
      createAndSendPrompt: async (prompt, navigate, userId) => {
        // Abort any existing in-flight stream before starting a new one
        const previousAbort = get().activeAbortController;
        if (previousAbort) {
          previousAbort.abort();
        }

        const cleanPrompt = prompt.trim();
        if (!cleanPrompt) return;

        const newSessionId = crypto.randomUUID();
        const shortTitle = cleanPrompt.length > 50 ? cleanPrompt.substring(0, 47) + "..." : cleanPrompt;
        const now = new Date().toISOString();

        // Optimistically append session to sidebar (0ms latency)
        const optimisticSession: ChatSessionMeta = {
          id: newSessionId,
          title: shortTitle,
          createdAt: now,
          updatedAt: now,
        };

        // Optimistically append user turn in memory (0ms latency)
        const optimisticUserTurn: ChatTurn = {
          id: crypto.randomUUID(),
          role: "user",
          content: cleanPrompt,
          createdAt: now,
        };

        // Initialize placeholder assistant turn that will stream tokens word-by-word
        const assistantTurnId = crypto.randomUUID();
        const streamingAssistantTurn: ChatTurn = {
          id: assistantTurnId,
          role: "assistant",
          content: "",
          data: {
            introText: "",
            sections: [],
            apps: [],
            comparisonFlows: [],
            uxInsights: "",
            suggestedFollowUps: [],
          },
          createdAt: now,
          isStreaming: true,
        };

        const abortController = new AbortController();

        set((state) => ({
          activeSessionId: newSessionId,
          sessions: [optimisticSession, ...state.sessions.filter((s) => s.id !== newSessionId)],
          threads: {
            ...state.threads,
            [newSessionId]: [optimisticUserTurn, streamingAssistantTurn],
          },
          isLoading: true,
          activeAbortController: abortController,
        }));

        navigate(`/aiworkspace/c/${newSessionId}`);

        // Check for Demo KYC query shortcut: Reuse permanent static demo ID so it NEVER creates a duplicate
        const isDemo =
          cleanPrompt.toLowerCase().includes("revolut") &&
          cleanPrompt.toLowerCase().includes("cash app") &&
          cleanPrompt.toLowerCase().includes("kyc");

        if (isDemo) {
          const demoSessionId = "demo-kyc-benchmark-revolut-cashapp";
          const demoUserTurn: ChatTurn = {
            id: "demo-user-turn-1",
            role: "user",
            content: cleanPrompt,
            createdAt: now,
          };
          const demoAssistantTurn: ChatTurn = {
            id: "demo-assistant-turn-1",
            role: "assistant",
            content: "",
            data: {
              introText: "",
              sections: [],
              apps: [],
              comparisonFlows: [],
              uxInsights: "",
              suggestedFollowUps: [],
            },
            createdAt: now,
            isStreaming: true,
          };

          // 1. Mount turn in streaming state with thinking status
          set((state) => ({
            activeSessionId: demoSessionId,
            threads: {
              ...state.threads,
              [demoSessionId]: [demoUserTurn, demoAssistantTurn],
            },
            isLoading: true,
            activeAbortController: null,
          }));

          navigate(`/aiworkspace/c/${demoSessionId}`);

          // 2. Claude-style Typewriter Streaming with abort controller & cleanup protection
          const streamAbort = new AbortController();
          set({ activeAbortController: streamAbort });

          setTimeout(async () => {
            const words = defaultDemoData.introText.split(" ");
            let streamIntro = "";

            for (let i = 0; i < words.length; i += 2) {
              if (streamAbort.signal.aborted || get().activeSessionId !== demoSessionId) {
                break;
              }

              const chunk = words.slice(i, i + 2).join(" ") + (i + 2 < words.length ? " " : "");
              streamIntro += chunk;

              set((state) => ({
                threads: {
                  ...state.threads,
                  [demoSessionId]: [
                    demoUserTurn,
                    {
                      ...demoAssistantTurn,
                      content: streamIntro,
                      data: {
                        ...defaultDemoData,
                        introText: streamIntro,
                        sections: [],
                        apps: [],
                        comparisonFlows: [],
                      },
                      isStreaming: true,
                    },
                  ],
                },
              }));

              await new Promise((r) => setTimeout(r, 35));
            }

            if (streamAbort.signal.aborted || get().activeSessionId !== demoSessionId) {
              return;
            }

            // 3. Reveal structured artifacts (Carousels, Cards, Follow-ups) once text completes
            set((state) => ({
              threads: {
                ...state.threads,
                [demoSessionId]: [
                  demoUserTurn,
                  {
                    ...demoAssistantTurn,
                    content: defaultDemoData.introText,
                    data: defaultDemoData,
                    isStreaming: false,
                  },
                ],
              },
              isLoading: false,
              activeAbortController: null,
            }));
          }, 700);

          return;
        }

        try {
          const clientMessageId = crypto.randomUUID();
          const isCognitiveEnabled =
            typeof window === "undefined" ||
            (window.localStorage.getItem("ENABLE_COGNITIVE_AI") !== "false" &&
              !window.location.search.includes("cognitive=false"));

          const res = await authFetch(`/ai/workspace-chat/stream`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(isCognitiveEnabled ? { "x-use-cognitive": "true" } : {}),
            },
            signal: abortController.signal,
            body: JSON.stringify({
              prompt: cleanPrompt,
              conversationHistory: [],
              useCognitive: isCognitiveEnabled,
              sessionId: newSessionId,
              userId,
              clientMessageId,
            }),
          });

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(buildStreamErrorMessage(res.status, errBody?.message || errBody?.error));
          }

          const reader = res.body?.getReader();
          if (!reader) throw new Error("No readable stream response");

          const decoder = new TextDecoder();
          let accumulatedText = "";
          let buffer = "";

          const isStale = () => abortController.signal.aborted || get().activeSessionId !== newSessionId;

          const processBuffer = (rawLines: string[]) => {
            for (const line of rawLines) {
              if (isStale()) return false;
              const eventMatch = line.match(/^event:\s*(.+)$/m);
              const dataMatch = line.match(/^data:\s*(.+)$/m);

              if (eventMatch && dataMatch) {
                const event = eventMatch[1].trim();
                let data: any;
                try {
                  data = JSON.parse(dataMatch[1].trim());
                } catch {
                  continue;
                }

                if (isStale()) return false;

                if (event === "thought_step" && data) {
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [newSessionId]: (state.threads[newSessionId] || []).map((t) => {
                        if (t.id !== assistantTurnId) return t;
                        const existingSteps = (t.data as AssistantTurnPayload)?.thoughtSteps || [];
                        const exists = existingSteps.some((s) => s.id === data.id);
                        const updatedSteps = exists
                          ? existingSteps.map((s) => (s.id === data.id ? { ...s, ...data } : s))
                          : [...existingSteps, data];
                        return {
                          ...t,
                          data: {
                            ...(t.data as AssistantTurnPayload),
                            thoughtSteps: updatedSteps,
                          },
                        };
                      }),
                    },
                  }));
                } else if (event === "thought_complete" && data.steps) {
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [newSessionId]: (state.threads[newSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              data: {
                                ...(t.data as AssistantTurnPayload),
                                thoughtSteps: data.steps,
                                thoughtDurationSeconds: data.durationSeconds,
                              },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "text_delta" && data.delta) {
                  accumulatedText += data.delta;
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [newSessionId]: (state.threads[newSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              content: accumulatedText,
                              data: { ...(t.data as AssistantTurnPayload), introText: accumulatedText },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "artifacts") {
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [newSessionId]: (state.threads[newSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              data: {
                                ...(t.data as AssistantTurnPayload),
                                introText: (t.data as AssistantTurnPayload)?.introText || accumulatedText,
                                sections: data.sections || [],
                                apps: data.apps || [],
                                comparisonFlows: data.comparisonFlows || [],
                                uxInsights: data.uxInsights || "",
                                thoughtSteps: data.thoughtSteps || (t.data as AssistantTurnPayload)?.thoughtSteps,
                                thoughtDurationSeconds: data.thoughtDurationSeconds || (t.data as AssistantTurnPayload)?.thoughtDurationSeconds,
                                suggestedFollowUps: data.suggestedFollowUps || [],
                              },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "error") {
                  throw new Error(
                    data?.message || data?.error || "An error occurred while generating the AI response."
                  );
                } else if (event === "done") {
                  receivedDone = true;
                  const finalSessionId = data.sessionId || newSessionId;
                  set((state) => {
                    const updatedSessions = state.sessions.map((s) =>
                      s.id === newSessionId ? { ...s, id: finalSessionId } : s
                    );
                    const currentThread = state.threads[newSessionId] || [];
                    const finalizedThread = currentThread.map((t) =>
                      t.id === assistantTurnId
                        ? { ...t, messageId: data.messageId, isStreaming: false }
                        : t
                    );
                    return {
                      sessions: updatedSessions,
                      activeSessionId: finalSessionId,
                      threads: {
                        ...state.threads,
                        [finalSessionId]: finalizedThread,
                      },
                      isLoading: false,
                    };
                  });
                }
              }
            }
            return true;
          };

          let receivedDone = false;
          streamLoop: while (true) {
            let readResult: ReadableStreamReadResult<Uint8Array>;
            try {
              readResult = await reader.read();
            } catch (readErr: any) {
              if (readErr.name === "AbortError") break streamLoop;
              throw readErr;
            }

            const { done, value } = readResult;
            if (done) {
              // Flush any remaining buffer terminated without trailing double-newline
              if (buffer.trim()) {
                processBuffer([buffer]);
              }
              break streamLoop;
            }

            if (isStale()) {
              try { await reader.cancel(); } catch {}
              break streamLoop;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            if (!processBuffer(lines)) {
              try { await reader.cancel(); } catch {}
              break streamLoop;
            }
          }

          if (!receivedDone && !isStale()) {
            if (!accumulatedText.trim()) {
              throw new Error("The AI stream ended unexpectedly. Please try again.");
            }
            set((state) => ({
              threads: {
                ...state.threads,
                [newSessionId]: (state.threads[newSessionId] || []).map((t) =>
                  t.id === assistantTurnId ? { ...t, isStreaming: false } : t
                ),
              },
              isLoading: false,
            }));
          }

          get().fetchSessions(userId);
          // Invalidate billing so token/credit balance updates live on screen without page refresh
          invalidateBillingStatus();
        } catch (err: any) {
          if (err.name === "AbortError") {
            set((state) => ({
              threads: {
                ...state.threads,
                [newSessionId]: (state.threads[newSessionId] || []).map((t) =>
                  t.id === assistantTurnId ? { ...t, isStreaming: false } : t
                ),
              },
            }));
            return;
          }

          console.warn("[AIChatStore] Stream failed:", err);
          const errorMessage =
            err instanceof Error && err.message
              ? err.message
              : "Unable to reach AI Workspace right now. Please try again.";
          const errorTurn: ChatTurn = {
            id: assistantTurnId,
            role: "assistant",
            content: errorMessage,
            data: {
              introText: errorMessage,
              sections: [],
              apps: [],
              comparisonFlows: [],
              suggestedFollowUps: [],
            },
            createdAt: new Date().toISOString(),
            isStreaming: false,
          };

          set((state) => ({
            threads: {
              ...state.threads,
              [newSessionId]: [optimisticUserTurn, errorTurn],
            },
          }));
        } finally {
          // Guaranteed reset of loading & abort controller regardless of connection drop or unhandled error
          if (get().activeAbortController === abortController) {
            set({ isLoading: false, activeAbortController: null });
          }
        }
      },

      // 4. Send follow-up in existing session with SSE stream
      sendFollowUp: async (prompt, userId) => {
        const { activeSessionId, threads, isLoading, activeAbortController } = get();
        if (!activeSessionId || !prompt.trim() || isLoading) return;

        // Abort any previous pending stream
        if (activeAbortController) {
          activeAbortController.abort();
        }

        const cleanPrompt = prompt.trim();
        const now = new Date().toISOString();
        const currentTurns = threads[activeSessionId] || [];

        const optimisticUserTurn: ChatTurn = {
          id: crypto.randomUUID(),
          role: "user",
          content: cleanPrompt,
          createdAt: now,
        };

        const assistantTurnId = crypto.randomUUID();
        const streamingAssistantTurn: ChatTurn = {
          id: assistantTurnId,
          role: "assistant",
          content: "",
          data: {
            introText: "",
            sections: [],
            apps: [],
            comparisonFlows: [],
            uxInsights: "",
            suggestedFollowUps: [],
          },
          createdAt: now,
          isStreaming: true,
        };

        const abortController = new AbortController();

        set((state) => ({
          threads: {
            ...state.threads,
            [activeSessionId]: [...currentTurns, optimisticUserTurn, streamingAssistantTurn],
          },
          isLoading: true,
          activeAbortController: abortController,
        }));

        try {
          const clientMessageId = crypto.randomUUID();
          const isCognitiveEnabled =
            typeof window === "undefined" ||
            (window.localStorage.getItem("ENABLE_COGNITIVE_AI") !== "false" &&
              !window.location.search.includes("cognitive=false"));

          const historyPayload = currentTurns.map((t) => ({
            role: t.role,
            content: t.content,
          }));

          const res = await authFetch(`/ai/workspace-chat/stream`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(isCognitiveEnabled ? { "x-use-cognitive": "true" } : {}),
            },
            signal: abortController.signal,
            body: JSON.stringify({
              prompt: cleanPrompt,
              conversationHistory: historyPayload,
              useCognitive: isCognitiveEnabled,
              sessionId: activeSessionId,
              userId,
              clientMessageId,
            }),
          });

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(buildStreamErrorMessage(res.status, errBody?.message || errBody?.error));
          }

          const reader = res.body?.getReader();
          if (!reader) throw new Error("No readable stream response");

          const decoder = new TextDecoder();
          let accumulatedText = "";
          let buffer = "";

          let receivedFollowUpDone = false;
          streamFollowUpLoop: while (true) {
            let readResult: ReadableStreamReadResult<Uint8Array>;
            try {
              readResult = await reader.read();
            } catch (readErr: any) {
              if (readErr.name === "AbortError") break streamFollowUpLoop;
              throw readErr;
            }

            const { done, value } = readResult;
            if (done || abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
              try { await reader.cancel(); } catch {}
              break streamFollowUpLoop;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
                try { await reader.cancel(); } catch {}
                break streamFollowUpLoop;
              }

              const eventMatch = line.match(/^event:\s*(.+)$/m);
              const dataMatch = line.match(/^data:\s*(.+)$/m);

              if (eventMatch && dataMatch) {
                const event = eventMatch[1].trim();
                let data: any;
                try {
                  data = JSON.parse(dataMatch[1].trim());
                } catch {
                  continue;
                }

                if (abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
                  try { await reader.cancel(); } catch {}
                  break streamFollowUpLoop;
                }

                if (event === "thought_step" && data) {
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [activeSessionId]: (state.threads[activeSessionId] || []).map((t) => {
                        if (t.id !== assistantTurnId) return t;
                        const existingSteps = (t.data as AssistantTurnPayload)?.thoughtSteps || [];
                        const exists = existingSteps.some((s) => s.id === data.id);
                        const updatedSteps = exists
                          ? existingSteps.map((s) => (s.id === data.id ? { ...s, ...data } : s))
                          : [...existingSteps, data];
                        return {
                          ...t,
                          data: {
                            ...(t.data as AssistantTurnPayload),
                            thoughtSteps: updatedSteps,
                          },
                        };
                      }),
                    },
                  }));
                } else if (event === "thought_complete" && data.steps) {
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              data: {
                                ...(t.data as AssistantTurnPayload),
                                thoughtSteps: data.steps,
                                thoughtDurationSeconds: data.durationSeconds,
                              },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "text_delta" && data.delta) {
                  accumulatedText += data.delta;
                  if (abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
                    try { await reader.cancel(); } catch {}
                    break streamFollowUpLoop;
                  }
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              content: accumulatedText,
                              data: { ...(t.data as AssistantTurnPayload), introText: accumulatedText },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "artifacts") {
                  if (abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
                    try { await reader.cancel(); } catch {}
                    break streamFollowUpLoop;
                  }
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? {
                              ...t,
                              data: {
                                ...(t.data as AssistantTurnPayload),
                                introText: (t.data as AssistantTurnPayload)?.introText || accumulatedText,
                                sections: data.sections || [],
                                apps: data.apps || [],
                                comparisonFlows: data.comparisonFlows || [],
                                uxInsights: data.uxInsights || "",
                                thoughtSteps: data.thoughtSteps || (t.data as AssistantTurnPayload)?.thoughtSteps,
                                thoughtDurationSeconds: data.thoughtDurationSeconds || (t.data as AssistantTurnPayload)?.thoughtDurationSeconds,
                                suggestedFollowUps: data.suggestedFollowUps || [],
                              },
                            }
                          : t
                      ),
                    },
                  }));
                } else if (event === "error") {
                  throw new Error(
                    data?.message || data?.error || "An error occurred while generating the AI response."
                  );
                } else if (event === "done") {
                  receivedFollowUpDone = true;
                  // Invalidate billing so remaining tokens update dynamically
                  invalidateBillingStatus();
                  if (abortController.signal.aborted || get().activeSessionId !== activeSessionId) {
                    try { await reader.cancel(); } catch {}
                    break streamFollowUpLoop;
                  }
                  set((state) => ({
                    threads: {
                      ...state.threads,
                      [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                        t.id === assistantTurnId
                          ? { ...t, messageId: data.messageId, isStreaming: false }
                          : t
                      ),
                    },
                    isLoading: false,
                    activeAbortController:
                      state.activeAbortController === abortController ? null : state.activeAbortController,
                  }));
                }
              }
            }
          }
          if (!receivedFollowUpDone && !abortController.signal.aborted) {
            if (!accumulatedText.trim()) {
              throw new Error("The AI stream ended unexpectedly. Please try again.");
            }
            set((state) => ({
              threads: {
                ...state.threads,
                [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                  t.id === assistantTurnId ? { ...t, isStreaming: false } : t
                ),
              },
              isLoading: false,
            }));
          }
        } catch (err: any) {
          if (err.name === "AbortError") {
            set((state) => ({
              threads: {
                ...state.threads,
                [activeSessionId]: (state.threads[activeSessionId] || []).map((t) =>
                  t.id === assistantTurnId ? { ...t, isStreaming: false } : t
                ),
              },
              isLoading: false,
              activeAbortController: null,
            }));
            return;
          }

          console.warn("[AIChatStore] Follow-up stream failed:", err);
          const errorMessage =
            err instanceof Error && err.message
              ? err.message
              : "Unable to reach AI Workspace right now. Please try again.";
          const errorTurn: ChatTurn = {
            id: assistantTurnId,
            role: "assistant",
            content: errorMessage,
            data: {
              introText: errorMessage,
              sections: [],
              apps: [],
              comparisonFlows: [],
              suggestedFollowUps: [],
            },
            createdAt: new Date().toISOString(),
            isStreaming: false,
          };

          set((state) => ({
            threads: {
              ...state.threads,
              [activeSessionId]: [...currentTurns, optimisticUserTurn, errorTurn],
            },
            isLoading: false,
            activeAbortController: null,
          }));
        } finally {
          if (get().activeAbortController === abortController) {
            set({ isLoading: false, activeAbortController: null });
          }
        }
      },

      // 5. Delete session
      deleteSession: async (sessionId) => {
        try {
          const res = await authFetch(`/ai/sessions/${sessionId}`, { method: "DELETE" });
          if (!res.ok) {
            throw new Error(`Failed to delete session (${res.status})`);
          }

          set((state) => {
            const nextThreads = { ...state.threads };
            delete nextThreads[sessionId];
            return {
              sessions: state.sessions.filter((s) => s.id !== sessionId),
              threads: nextThreads,
              activeSessionId: state.activeSessionId === sessionId ? null : state.activeSessionId,
            };
          });
        } catch (err) {
          console.warn("[AIChatStore] deleteSession error:", err);
        }
      },
    }),
    {
      name: "zibo_ai_chat_cache",
      partialize: (state) => {
        const keptSessions = state.sessions.slice(0, 30);
        const keptIds = new Set(keptSessions.map((s) => s.id));
        const keptThreads: Record<string, ChatTurn[]> = {};
        for (const [id, turns] of Object.entries(state.threads)) {
          if (keptIds.has(id)) {
            keptThreads[id] = turns;
          }
        }
        return {
          sessions: keptSessions,
          threads: keptThreads,
        };
      },
    }
  )
);
