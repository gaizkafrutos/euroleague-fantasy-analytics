/** Las cuentas largas de Mi equipo: montar el mejor, el plan de cambios y los
 *  recambios. Tardan décimas de segundo, así que corren en otro hilo
 *  (`squad.worker.ts`) y la cancha se mueve sin tirones mientras tanto. */
import { buildSquad, checkSquad, planTrades, suggestSwaps, type BuiltSquad, type Swap, type TradePlan } from "@/lib/squad";
import type { Player } from "@/lib/types";

export interface Jobs {
  build: { ask: { budget: number }; get: BuiltSquad & { budget: number; scored: number } };
  plan: { ask: { ids: number[]; coach: number | null; budget: number; limit: number }; get: TradePlan };
  swaps: { ask: { ids: number[]; coach: number | null; budget: number }; get: Swap[] };
}
export type Job = keyof Jobs;

export function solver(market: Player[], coaches: Player[]) {
  const byId = new Map([...market, ...coaches].map((player) => [player.id, player]));
  const pick = (ids: number[]) => ids.map((id) => byId.get(id)).filter((player): player is Player => Boolean(player));
  const one = (id: number | null) => (id === null ? null : (byId.get(id) ?? null));

  const jobs: { [K in Job]: (ask: Jobs[K]["ask"]) => Jobs[K]["get"] } = {
    build({ budget }) {
      const built = buildSquad(market, budget, coaches);
      return { ...built, budget, scored: checkSquad(built.players, budget, built.coach).scored };
    },
    plan: ({ ids, coach, budget, limit }) =>
      planTrades({ players: pick(ids), coach: one(coach) }, market, coaches, budget, limit),
    swaps: ({ ids, coach, budget }) => suggestSwaps(pick(ids), market, budget, one(coach), 5, coaches),
  };
  return <K extends Job>(job: K, ask: Jobs[K]["ask"]): Jobs[K]["get"] => jobs[job](ask);
}
