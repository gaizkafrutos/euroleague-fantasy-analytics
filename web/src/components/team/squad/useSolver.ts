"use client";

import { useCallback, useEffect, useRef } from "react";

import type { Job, Jobs } from "@/lib/squad-math";
import type { Player } from "@/lib/types";

/** Pide una cuenta larga al otro hilo. Si el navegador no lo permite, se hace
 *  en este: tarda igual, solo que la pantalla espera. */
export function useSolver(market: Player[], coaches: Player[]) {
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, { job: Job; ask: Jobs[Job]["ask"]; done: (get: never) => void }>());
  const count = useRef(0);

  const here = useCallback(
    async (job: Job, ask: Jobs[Job]["ask"]) => (await import("@/lib/squad-math")).solver(market, coaches)(job, ask),
    [market, coaches],
  );

  useEffect(() => () => worker.current?.terminate(), []);

  return useCallback(
    <K extends Job>(job: K, ask: Jobs[K]["ask"]) =>
      new Promise<Jobs[K]["get"]>((resolve) => {
        const done = resolve as (get: never) => void;
        const id = (count.current += 1);
        try {
          if (!worker.current) {
            const made = new Worker(new URL("../../../lib/squad.worker.ts", import.meta.url), { type: "module" });
            made.onmessage = ({ data }: MessageEvent<{ id: number; get: never }>) => {
              waiting.current.get(data.id)?.done(data.get);
              waiting.current.delete(data.id);
            };
            made.onerror = () => {
              for (const item of waiting.current.values()) void here(item.job, item.ask).then((get) => item.done(get as never));
              waiting.current.clear();
            };
            made.postMessage({ market, coaches });
            worker.current = made;
          }
          waiting.current.set(id, { job, ask, done });
          worker.current.postMessage({ id, job, ask });
        } catch {
          waiting.current.delete(id);
          void here(job, ask).then((get) => done(get as never));
        }
      }),
    [market, coaches, here],
  );
}
