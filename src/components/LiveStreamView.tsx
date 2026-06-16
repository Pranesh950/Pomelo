import { useEffect, useRef, useState, useCallback } from "react";

type AgentSection = {
  agent: string;
  content: string;
};

function getAgentColor(agentName: string): { badge: string; border: string } {
  if (agentName.includes("Agent-0")) return { badge: "bg-[#3e1d1d] text-[#ff6666] border-[#5e2d2d]", border: "border-l-[#ff6666]" };
  if (agentName.includes("Agent-1")) return { badge: "bg-[#1d2e3e] text-[#66b3ff] border-[#2d455e]", border: "border-l-[#66b3ff]" };
  if (agentName.includes("Agent-2")) return { badge: "bg-[#1d3e1d] text-[#66ff66] border-[#2d5e2d]", border: "border-l-[#66ff66]" };
  if (agentName.includes("Agent-3")) return { badge: "bg-[#2e1d3e] text-[#b366ff] border-[#452d5e]", border: "border-l-[#b366ff]" };
  if (agentName.includes("Agent-4")) return { badge: "bg-[#3d331d] text-[#ffcc66] border-[#5c4a2d]", border: "border-l-[#ffcc66]" };
  if (agentName.includes("System") || agentName.includes("Orchestrator")) return { badge: "bg-gray-800 text-slate-300 border-gray-700", border: "border-l-slate-400" };
  return { badge: "bg-gray-800 text-gray-400 border-gray-700", border: "border-l-gray-500" };
}

export default function LiveStreamView({ tempId, onDone, onClose, onConnected, onSave, isMinimized, onMinimize }: { tempId: string; onDone?: () => void; onClose?: () => void; onConnected?: () => void; onSave?: (profile: any, bannerImage?: string, bannerAttribution?: string) => void; isMinimized?: boolean; onMinimize?: () => void }) {
  const [agents, setAgents] = useState<AgentSection[]>([]);
  const [streamText, setStreamText] = useState("");
  const [profileData, setProfileData] = useState<any>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentAgent, setCurrentAgent] = useState("");
  const [streamError, setStreamError] = useState("");
  const [isDone, setIsDone] = useState(false);
  const [bannerFileDataUrl, setBannerFileDataUrl] = useState<string | null>(null);
  const [bannerAttribution, setBannerAttribution] = useState("");
  const [noBanner, setNoBanner] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;

  useEffect(() => {
    const es = new EventSource(`/api/startups/stream/${tempId}`);
    let profileJson = "";

    es.addEventListener("connected", () => {
      onConnectedRef.current?.();
    });

    es.addEventListener("agent", (e) => {
      const data = JSON.parse(e.data);
      setCurrentAgent(data.agent);
      setAgents(prev => [...prev, data]);
    });

    es.addEventListener("token", (e) => {
      const data = JSON.parse(e.data);
      setIsStreaming(true);
      setCurrentAgent("Agent-4");
      profileJson += data.text;
      setStreamText(profileJson);
    });

    es.addEventListener("profile", (e) => {
      const data = JSON.parse(e.data);
      setProfileData(data.profile);
    });

    es.addEventListener("error", (e: any) => {
      if (!e.data) return;
      try {
        const data = JSON.parse(e.data);
        setStreamError(data.error || "Generation pipeline failed");
      } catch {}
    });

    es.addEventListener("done", () => {
      setIsStreaming(false);
      setIsDone(true);
    });

    es.onerror = () => {};

    return () => es.close();
  }, [tempId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [agents, streamText]);

  // Minimized view: compact header bar
  if (isMinimized) {
    const statusColor = streamError ? "bg-[#ff5f56]" : isDone ? "bg-[#27c93f]" : isStreaming ? "bg-green-500" : "bg-gray-600";
    return (
      <div
        onClick={onMinimize}
        className="flex items-center justify-between px-3 py-2 bg-[#1a1a1c] border border-[#2a2a2c] rounded-sm cursor-pointer hover:bg-[#222225] transition-colors font-mono text-xs select-none"
      >
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${statusColor} ${isStreaming ? "animate-pulse" : ""}`} />
          <span className="text-[10px] text-gray-400 tracking-wide font-bold uppercase">pipeline — {tempId?.substring(0, 10)}...</span>
        </div>
        <div className="flex items-center gap-2">
          {profileData && <span className="text-[9px] text-[#27c93f]">{profileData.name}</span>}
          {onClose && (
            <button
              onClick={(e) => { e.stopPropagation(); onClose(); }}
              className="text-[9px] text-gray-500 hover:text-red-400 cursor-pointer px-1"
              title="Close"
            >
              x
            </button>
          )}
          <span className="text-[9px] text-gray-600">[+]</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col bg-[#0d0d0f] font-mono text-xs border border-[#2a2a2c] rounded-sm">
      {/* Terminal Title Bar */}
      <div className="shrink-0 flex items-center justify-between px-4 py-2 bg-[#1a1a1c] border-b border-[#2a2a2c] select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
          </div>
          <span className="text-[10px] text-gray-500 tracking-wide font-bold uppercase">research-pipeline — {tempId?.substring(0, 12)}...</span>
        </div>
        <div className="flex items-center gap-2">
          {isDone && !streamError && <span className="h-1.5 w-1.5 bg-[#27c93f] rounded-full" />}
          {isDone && streamError && <span className="h-1.5 w-1.5 bg-[#ff5f56] rounded-full" />}
          {isStreaming && <span className="h-1.5 w-1.5 bg-green-500 rounded-full animate-pulse" />}
          {onMinimize && (
            <button
              onClick={(e) => { e.stopPropagation(); onMinimize(); }}
              className="text-[10px] text-gray-500 hover:text-gray-300 uppercase tracking-wider cursor-pointer px-2 py-0.5 rounded-sm hover:bg-[#2a2a2c] transition-colors"
              title="Minimize"
            >
              _
            </button>
          )}
          {onClose && (
            <button
              onClick={(e) => { e.stopPropagation(); onClose(); }}
              className="text-[10px] text-gray-500 hover:text-red-400 uppercase tracking-wider cursor-pointer px-2 py-0.5 rounded-sm hover:bg-[#2a2a2c] transition-colors"
              title="Close"
            >
              x
            </button>
          )}
        </div>
      </div>

      {/* Terminal Body */}
      <div className="overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-[#2a2a2c] scrollbar-track-transparent max-h-[70vh]">
        {/* Agent Log Entries */}
        {agents.map((section, i) => {
          const colors = getAgentColor(section.agent);
          return (
            <div
              key={i}
              className={`border-l-2 ${colors.border} pl-3 py-1 hover:bg-[#ffffff08] transition-colors rounded-r-sm`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-1.5 py-0.5 rounded-sm border text-[9px] font-bold tracking-wide uppercase select-none ${colors.badge}`}>
                  {section.agent}
                </span>
              </div>
              <pre className="text-gray-300 whitespace-pre-wrap break-words leading-relaxed text-[11px]">
                {section.content}
              </pre>
            </div>
          );
        })}

        {/* Streaming Agent-4 Output */}
        {isStreaming && (
          <div className="border-l-2 border-l-[#ffcc66] pl-3 py-1 rounded-r-sm">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-1.5 py-0.5 rounded-sm border text-[9px] font-bold tracking-wide uppercase select-none bg-[#3d331d] text-[#ffcc66] border-[#5c4a2d]">
                Agent-4
              </span>
              <span className="text-[9px] text-gray-600 tracking-wider uppercase">Synthesizing...</span>
            </div>
            <pre className="text-gray-300 whitespace-pre-wrap break-words leading-relaxed text-[11px]">
              {streamText || " "}
              <span className="inline-block w-1.5 h-3.5 bg-[#ffcc66] animate-pulse ml-0.5 align-middle" />
            </pre>
          </div>
        )}

        {/* Profile Complete */}
        {profileData && (
          <div className="mt-4 border border-[#1a3a1a] bg-[#0d1f0d] rounded-sm p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1.5 w-1.5 bg-[#27c93f] rounded-full" />
              <span className="text-[10px] font-bold text-[#27c93f] uppercase tracking-wider">Profile Complete</span>
            </div>
            <div className="font-bold text-sm text-gray-100">{profileData.name}</div>
            {profileData.profile?.summary && (
              <div className="text-gray-400 mt-1 text-[11px] leading-relaxed">{profileData.profile.summary}</div>
            )}

            {isDone && (
              <div className="mt-3 border-t border-[#1a3a1a] pt-3 space-y-3">
                <p className="text-[9px] text-gray-500 uppercase tracking-wider font-bold">Banner Image (optional)</p>

                {!noBanner && !bannerFileDataUrl && (
                  <label className="flex items-center justify-center gap-2 rounded-sm border border-dashed border-gray-600 bg-[#1a1a1c] py-3 px-3 cursor-pointer hover:border-gray-400 transition-colors text-[11px] text-gray-400 hover:text-gray-300">
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const reader = new FileReader();
                          reader.onload = () => setBannerFileDataUrl(reader.result as string);
                          reader.readAsDataURL(f);
                        }
                      }}
                    />
                    + Upload Banner Image
                  </label>
                )}

                {bannerFileDataUrl && (
                  <div className="relative">
                    <img src={bannerFileDataUrl} alt="" className="w-full h-24 object-cover rounded-sm" />
                    <button
                      onClick={() => setBannerFileDataUrl(null)}
                      className="absolute top-1 right-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded-sm hover:bg-black/80 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <input
                  type="text"
                  value={bannerAttribution}
                  onChange={(e) => setBannerAttribution(e.target.value)}
                  placeholder="Photo attribution (e.g. 'Photo by John Doe on Unsplash')"
                  className="w-full bg-[#1a1a1c] border border-[#2a2a2c] rounded-sm px-3 py-2 text-[11px] text-gray-300 placeholder-gray-600 focus:outline-none focus:border-gray-500"
                />

                <div className="flex gap-2">
                  <button
                    onClick={() => onSave?.(profileData, bannerFileDataUrl || undefined, bannerAttribution || undefined)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-sm border border-[#27c93f]/30 bg-[#27c93f]/10 py-2 text-[11px] font-bold text-[#27c93f] hover:bg-[#27c93f]/20 active:scale-95 transition-all cursor-pointer uppercase tracking-wider"
                  >
                    Save to Directory
                  </button>
                  {!noBanner && (
                    <button
                      onClick={() => { setNoBanner(true); setBannerFileDataUrl(null); setBannerAttribution(""); }}
                      className="flex-1 rounded-sm border border-gray-700 bg-transparent py-2 text-[11px] font-bold text-gray-500 hover:text-gray-300 hover:border-gray-500 active:scale-95 transition-all cursor-pointer uppercase tracking-wider"
                    >
                      No Banner
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {streamError && (
          <div className="border border-[#3a1a1a] bg-[#1f0d0d] rounded-sm p-3">
            <div className="flex items-center gap-2 mb-1">
              <span className="h-1.5 w-1.5 bg-[#ff5f56] rounded-full" />
              <span className="text-[10px] font-bold text-[#ff5f56] uppercase tracking-wider">Pipeline Error</span>
            </div>
            <pre className="text-red-300 whitespace-pre-wrap break-words text-[11px] leading-relaxed">{streamError}</pre>
            <p className="text-gray-600 text-[10px] mt-2">Check API keys and try again.</p>
          </div>
        )}

        {/* Waiting State */}
        {!isStreaming && !streamError && agents.length === 0 && !profileData && !isDone && (
          <div className="flex items-center justify-center h-full text-gray-600">
            <div className="text-center">
              <div className="mb-3 flex justify-center gap-1">
                <span className="w-2 h-2 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-[11px] italic">awaiting container node allocation...</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} className="h-2" />
      </div>
    </div>
  );
}
