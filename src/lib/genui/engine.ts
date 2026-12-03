"use client";

import React from "react";

import type { ChoiceStep } from "../choice-prompt";
import { errorText } from "../stream-response";
import { PROMPT_VERSION } from "../system-prompt";
import { declaredInputs } from "./selection";
import { templateProgram } from "./template";

// Turns a ChoiceStep into an OpenUI Lang picker while spending as few model calls as possible:
//   1. cache   — the same parameter/options was generated before in this session (in memory)
//   2. model   — two calls at a time (the picker on screen first)
//   3. template — built locally (template.ts) when generation is off, throttled or failed
// Jobs nobody is watching by the time they reach the front of the queue are dropped unsent.

export type Source = "cache" | "model" | "template";
export type JobState = {
  key: string;
  status: "queued" | "streaming" | "done";
  source: Source;
  program: string;
  reason?: string;
  ms?: number;
};
export type CacheEntry = {
  key: string;
  step: ChoiceStep;
  model: string;
  program: string;
  createdAt: number;
  edited?: boolean;
};
export type GenerationLimits = {
  model: string;
  generate: boolean;
  // Why generate is false, for the card badge; defaults to "Generation off".
  offReason?: string;
};

const CACHE_KEY = "aia-genui:cache:v1";
const CACHE_LIMIT = 150;

// ---------- change notifications (cache + usage), for the design panel ----------

const storeListeners = new Set<() => void>();
let storeVersion = 0;
const emit = () => {
  storeVersion++;
  storeListeners.forEach((l) => l());
};
export function useStoreVersion(): number {
  return React.useSyncExternalStore(
    (l) => (storeListeners.add(l), () => storeListeners.delete(l)),
    () => storeVersion,
    () => 0,
  );
}

// ---------- cache ----------

export function stepKey(step: ChoiceStep, model: string): string {
  return JSON.stringify({
    v: PROMPT_VERSION,
    model,
    c: step.context ?? null,
    // With no options given, the model draws them from what was typed (a hotel area in the trip's
    // city), so a design made for one request must not be reused for another.
    q: step.options.length === 0 && !step.valueType ? (step.query ?? null) : null,
    p: step.parameter,
    t: step.valueType ?? null,
    o: step.options.map((o) => [
      o.value,
      o.text,
      o.icon ?? null,
      o.imageUrl ?? null,
      o.itemCount ?? null,
    ]),
  });
}

// Entries made with an older prompt version are dropped, so a prompt change regenerates.
const currentVersion = (e: CacheEntry) => {
  try {
    return JSON.parse(e.key).v === PROMPT_VERSION;
  } catch {
    return false;
  }
};

// Designs live in memory for the session. Only when "Reuse designs across visits" is on are they
// also kept in localStorage (and reused); turning it off deletes what was stored.
let persist: boolean | undefined;
let session: CacheEntry[] = [];

function readStored(): CacheEntry[] {
  try {
    const all: CacheEntry[] = JSON.parse(
      localStorage.getItem(CACHE_KEY) ?? "[]",
    );
    return all.filter(currentVersion);
  } catch {
    return [];
  }
}

export function setPersistence(on: boolean) {
  if (on === persist) return;
  persist = on;
  if (on) {
    const merged = [
      ...session,
      ...readStored().filter((e) => !session.some((s) => s.key === e.key)),
    ];
    writeCache(merged);
  } else {
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch {}
    emit();
  }
}

function readCache(): CacheEntry[] {
  return persist ? readStored() : session.filter(currentVersion);
}

function writeCache(entries: CacheEntry[]) {
  session = entries.slice(0, CACHE_LIMIT);
  if (persist) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(session));
    } catch {}
  }
  emit();
}

export const listCache = (): CacheEntry[] => readCache();
export const getCached = (key: string) =>
  readCache().find((e) => e.key === key);

export function putCache(entry: CacheEntry) {
  writeCache([entry, ...readCache().filter((e) => e.key !== entry.key)]);
  const job = jobs.get(entry.key);
  if (job)
    update(job, { program: entry.program, source: "cache", status: "done" });
}

export function deleteCache(key: string) {
  writeCache(readCache().filter((e) => e.key !== key));
  jobs.delete(key);
}

// A new request: forget this session's designs so its pickers are designed afresh. Designs kept
// across visits stay.
export function startOver() {
  if (!persist) writeCache([]);
}

export function clearCache() {
  writeCache([]);
  jobs.clear();
}

// ---------- when the model is not asked ----------

// Why a design is not asked of the model, if it is not: only ever because there is no model key.
// The page keeps no budget of its own; the server's request limit (lib/guard.ts) is the only cap,
// and a picker that falls back to the built-in list says why under it.
export function denial(limits: GenerationLimits): string | undefined {
  return limits.generate ? undefined : (limits.offReason ?? "Generation off");
}

// ---------- jobs ----------

// What one generated piece of UI needs: where to ask for it, what a valid answer starts with, a
// local fallback, and (optionally) where finished designs are remembered.
export type GenSpec = {
  key: string;
  endpoint: string;
  body: unknown;
  root: RegExp;
  template: () => string;
  // Extra check on a finished program (e.g. it must show the exact value it was given).
  valid?: (program: string) => boolean;
  cached?: () => string | undefined;
  save?: (program: string) => void;
  // "high" (the picker being chosen from) runs before "low" (answered views, prefetches).
  priority?: "high" | "low";
};

type Job = JobState & { spec: GenSpec; listeners: Set<() => void> };
const jobs = new Map<string, Job>();

// Up to two calls at a time; the picker on screen goes first.
const MAX_IN_FLIGHT = 2;
const waiting: { key: string; limits: GenerationLimits; high: boolean }[] = [];
let inFlight = 0;
function enqueue(key: string, limits: GenerationLimits, high: boolean) {
  waiting.push({ key, limits, high });
  // Started on the next tick, once the view that asked has subscribed (an unwatched job is dropped).
  queueMicrotask(pump);
}
function pump() {
  while (inFlight < MAX_IN_FLIGHT && waiting.length) {
    const i = Math.max(
      0,
      waiting.findIndex((w) => w.high),
    );
    const [next] = waiting.splice(i, 1);
    inFlight++;
    runJob(next.key, next.limits).finally(() => {
      inFlight--;
      pump();
    });
  }
}

function update(job: Job, patch: Partial<JobState>) {
  Object.assign(job, patch);
  // New object identity so useSyncExternalStore sees the change.
  const snapshot = { ...job };
  jobs.set(job.key, Object.assign(snapshot, { listeners: job.listeners }));
  job.listeners.forEach((l) => l());
}

function startJob(spec: GenSpec, limits: GenerationLimits): Job {
  // A design already made for this trip (or kept across visits, or edited in the design panel) is
  // reused, so reopening a parameter shows the same picker; a new trip starts from scratch.
  const { key } = spec;
  const cached = spec.cached?.();
  const base = { key, spec, listeners: new Set<() => void>() };
  if (cached) {
    const job: Job = {
      ...base,
      status: "done",
      source: "cache",
      program: cached,
    };
    jobs.set(key, job);
    return job;
  }
  const refused = denial(limits);
  if (refused) {
    // Not stored as a job, so the view retries once the limit clears.
    return {
      ...base,
      status: "done",
      source: "template",
      program: spec.template(),
      reason: refused,
    };
  }

  const job: Job = { ...base, status: "queued", source: "model", program: "" };
  jobs.set(key, job);
  enqueue(key, limits, spec.priority !== "low");
  return job;
}

async function runJob(key: string, limits: GenerationLimits) {
  const job = jobs.get(key);
  if (!job) return;
  if (job.listeners.size === 0) {
    jobs.delete(key); // nobody is looking any more: skip the call
    return;
  }
  const { spec } = job;
  const refused = denial(limits);
  if (refused) {
    update(job, {
      status: "done",
      source: "template",
      program: spec.template(),
      reason: refused,
    });
    jobs.delete(key);
    return;
  }

  update(jobs.get(key)!, { status: "streaming" });
  const start = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(spec.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: spec.body, model: limits.model }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body)
      throw new Error((await errorText(res)).slice(0, 200));
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      update(jobs.get(key)!, { program: text });
    }
    const program =
      text.match(/```openui-lang\n([\s\S]*?)```/)?.[1]?.trim() ?? text.trim();
    if (!spec.root.test(program))
      throw new Error("model answer had the wrong root");
    if (spec.valid && !spec.valid(program))
      throw new Error("model answer failed its check");
    const ms = performance.now() - start;
    // Save first: saving marks a watched job as "cache", and this one was just generated.
    spec.save?.(program);
    update(jobs.get(key)!, { status: "done", source: "model", program, ms });
  } catch (err) {
    const reason = controller.signal.aborted
      ? "Timed out"
      : `Error: ${err instanceof Error ? err.message : err}`;
    update(jobs.get(key)!, {
      status: "done",
      source: "template",
      program: spec.template(),
      reason,
    });
    jobs.delete(key);
  } finally {
    clearTimeout(timeout);
  }
}

// ---------- pickers ----------

// The /api/choice route takes a /suggest-shaped suggestion.
function toSuggestion(step: ChoiceStep) {
  return {
    text: step.parameter,
    value_type: step.valueType,
    options: step.options.map((o) => ({
      text: o.text,
      value: o.value,
      icon: o.icon,
      image_url: o.imageUrl,
      item_count: o.itemCount,
      is_tappable: true,
    })),
  };
}

function pickerSpec(
  step: ChoiceStep,
  model: string,
  priority: GenSpec["priority"] = "high",
): GenSpec {
  const key = stepKey(step, model);
  return {
    key,
    endpoint: "/api/choice",
    body: {
      query: step.query,
      context: step.context,
      suggestion: toSuggestion(step),
    },
    root: /root\s*=\s*Pick\(/,
    // One parameter, one picker: a design with none, or with several, is thrown away and the
    // built-in list drawn in its place.
    valid: (program) => declaredInputs(program).length === 1,
    priority,
    template: () => templateProgram(step),
    // A date or a date range is always the calendar: drawn at once, with no model call.
    cached: () =>
      getCached(key)?.program ??
      (step.valueType ? templateProgram(step) : undefined),
    save: (program) =>
      putCache({ key, step, model, program, createdAt: Date.now() }),
  };
}

// ---------- hooks ----------

const IDLE: JobState = {
  key: "",
  status: "done",
  source: "template",
  program: "",
};

// Generated UI for a spec (null = nothing to show).
export function useGenerated(
  spec: GenSpec | null,
  limits: GenerationLimits,
): JobState {
  const key = spec?.key ?? "";
  const [local, setLocal] = React.useState<JobState | null>(null);
  // The spec is fully described by its key; keep the latest one for when a job starts.
  const latest = React.useRef(spec);
  React.useEffect(() => {
    latest.current = spec;
  });

  React.useEffect(() => {
    const spec = latest.current;
    if (!spec) return;
    let job = jobs.get(key);
    if (!job) job = startJob(spec, limits);
    const listener = () => setLocal(stripListeners(jobs.get(key) ?? job!));
    job.listeners.add(listener);
    setLocal(stripListeners(job));
    return () => {
      const current = jobs.get(key);
      current?.listeners.delete(listener);
      job!.listeners.delete(listener);
      // Once nothing shows this design, drop the job; a finished design stays in the session
      // store, so a view that comes back reuses it. The delay rides out remounts (StrictMode).
      setTimeout(() => {
        const still = jobs.get(key);
        if (still && still.listeners.size === 0 && still.status === "done")
          jobs.delete(key);
      }, 1500);
    };
  }, [key, limits]);

  if (!spec) return IDLE;
  return local && local.key === key
    ? local
    : { key, status: "queued", source: "model", program: "" };
}

// A generated picker for a step. `allowModel` false skips the model (cache or template only);
// "low" priority designs it behind whatever is on screen (a prefetch).
export function useGeneratedUI(
  step: ChoiceStep | null,
  limits: GenerationLimits,
  allowModel: boolean,
  priority: GenSpec["priority"] = "high",
): JobState {
  const effective = React.useMemo(
    () => ({
      ...limits,
      generate: limits.generate && allowModel,
      offReason: limits.generate && !allowModel ? "Not designed" : undefined,
    }),
    [limits, allowModel],
  );
  const key = step ? stepKey(step, limits.model) : "";
  const spec = React.useMemo(
    () => (step ? pickerSpec(step, limits.model, priority) : null),
    // The step is fully described by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return useGenerated(spec, effective);
}

function stripListeners(job: Job): JobState {
  const { key, status, source, program, reason, ms } = job;
  return { key, status, source, program, reason, ms };
}

// Forces a fresh model call for one step (the design panel's "Generate" button). Still obeys the
// rate limit and daily budget; a refusal resolves with the template and its reason.
export function regenerate(
  step: ChoiceStep,
  limits: GenerationLimits,
): Promise<JobState> {
  const spec = pickerSpec(step, limits.model);
  deleteCache(spec.key);
  return new Promise((resolve) => {
    const job = startJob(spec, { ...limits, generate: true });
    if (job.status === "done") return resolve(stripListeners(job));
    const listener = () => {
      const current = jobs.get(spec.key) ?? job;
      if (current.status !== "done") return;
      job.listeners.delete(listener);
      resolve(stripListeners(current));
    };
    job.listeners.add(listener);
  });
}
