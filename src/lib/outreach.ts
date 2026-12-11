import { CHANNELS, type Channel, type Touchpoint } from "./types";

export type ChannelRate = { sent: number; replied: number; rate: number };

/** Reactiepercentage op uitgaande berichten, per kanaal. */
export function responseRateByChannel(tps: Touchpoint[]): Record<Channel, ChannelRate> {
  const out = Object.fromEntries(CHANNELS.map((c) => [c, { sent: 0, replied: 0, rate: 0 }])) as Record<Channel, ChannelRate>;
  for (const t of tps) {
    if (t.direction !== "uit") continue;
    out[t.channel].sent++;
    if (t.replied) out[t.channel].replied++;
  }
  for (const c of CHANNELS) out[c].rate = out[c].sent ? out[c].replied / out[c].sent : 0;
  return out;
}
