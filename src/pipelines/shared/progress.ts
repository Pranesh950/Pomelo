import { ProgressCallback, ProgressEvent } from "./types";

export function createProgressEmitter(
  tempId: string | undefined,
  generationProgresses: Map<string, any>,
  broadcastStream: (tempId: string, event: string, data: any) => void
): ProgressCallback {
  return (event: ProgressEvent) => {
    if (tempId) {
      const existing = generationProgresses.get(tempId) || {
        name: "",
        stage: "Initializing...",
        status: "running" as const,
        percent: 0,
        logs: []
      };
      existing.stage = event.stage;
      existing.percent = event.percent;
      existing.logs = [...existing.logs, {
        type: "system",
        agent: "Pipeline",
        message: event.message || event.stage,
        timestamp: new Date().toISOString(),
        metadata: event.metadata
      }];
      generationProgresses.set(tempId, existing);
    }
    if (tempId && broadcastStream) {
      broadcastStream(tempId, "agent", { agent: "Pipeline", content: event.message || event.stage });
    }
  };
}

export function emitProgress(callback: ProgressCallback | undefined, stage: string, percent: number, message?: string, metadata?: Record<string, any>) {
  if (callback) {
    callback({ stage, percent, message, metadata });
  }
}