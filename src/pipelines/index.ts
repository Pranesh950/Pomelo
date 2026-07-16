import type { Startup } from "../types";
import { runWritePipeline } from "./write-pipeline";
import { runImprovePipeline } from "./improve-pipeline";
import { runUpdatePipeline } from "./update-pipeline";
import type { ProgressEvent, ProgressCallback, WritePipelineInput, WritePipelineOutput, ImprovePipelineInput, ImprovePipelineOutput, UpdatePipelineInput, UpdatePipelineOutput } from "./shared/types";
import { writeStartupAtomic, readStartups } from "./storage/transactional";

export interface RunOptions {
  firestoreDb?: any;
  logger?: (event: ProgressEvent) => void;
}

export async function runWrite(input: WritePipelineInput, options: RunOptions = {}): Promise<WritePipelineOutput> {
  return runWritePipeline(input, {
    firestoreDb: options.firestoreDb,
    onProgress: options.logger,
  });
}

export async function runImprove(input: ImprovePipelineInput, options: RunOptions = {}): Promise<ImprovePipelineOutput> {
  let startup = input.startup;
  if (!startup) {
    const list = readStartups();
    startup = list.find(s => s.id === input.startup.id) || input.startup;
  }
  return runImprovePipeline({ ...input, startup }, {
    firestoreDb: options.firestoreDb,
    onProgress: options.logger,
  });
}

export async function runUpdate(input: UpdatePipelineInput, options: RunOptions = {}): Promise<UpdatePipelineOutput> {
  let startup = input.startup;
  if (!startup) {
    const list = readStartups();
    startup = list.find(s => s.id === input.startup.id) || input.startup;
  }
  return runUpdatePipeline({ ...input, startup }, {
    firestoreDb: options.firestoreDb,
    onProgress: options.logger,
  });
}

export async function loadStartupById(id: string): Promise<Startup | null> {
  const list = readStartups();
  return list.find(s => s.id === id) || null;
}

export async function persistStartup(startup: Startup, firestoreDb?: any): Promise<{ success: boolean; version?: string }> {
  const result = await writeStartupAtomic(startup, undefined, { firestoreDb, retries: 3 });
  return { success: result.success, version: result.version };
}

export { runWritePipeline, runImprovePipeline, runUpdatePipeline };
export type { WritePipelineInput, WritePipelineOutput, ImprovePipelineInput, ImprovePipelineOutput, UpdatePipelineInput, UpdatePipelineOutput };
export type { ProgressCallback, ProgressEvent };