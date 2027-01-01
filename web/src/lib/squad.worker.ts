import { solver, type Job, type Jobs } from "@/lib/squad-math";
import type { Player } from "@/lib/types";

type Message = { market: Player[]; coaches: Player[] } | { id: number; job: Job; ask: Jobs[Job]["ask"] };

let solve: ReturnType<typeof solver> | null = null;

self.onmessage = ({ data }: MessageEvent<Message>) => {
  if ("market" in data) solve = solver(data.market, data.coaches);
  else if (solve) self.postMessage({ id: data.id, get: solve(data.job, data.ask) });
};
