import type { PlotSummary } from "./api/types";

export type ListEntry =
  | { kind: "plot"; plot: PlotSummary }
  | { kind: "group"; filenumber: number; plots: PlotSummary[] };

/** Plots sharing a file number are collected into one group, placed where
 * its first member falls in the (already sorted) list. A file number held
 * by a single plot, or no file number at all, stays a plain card. */
export function groupByFilenumber(plots: PlotSummary[]): ListEntry[] {
  const members = new Map<number, PlotSummary[]>();
  for (const plot of plots) {
    if (plot.filenumber === null) continue;
    const list = members.get(plot.filenumber);
    if (list) list.push(plot);
    else members.set(plot.filenumber, [plot]);
  }
  const entries: ListEntry[] = [];
  const placed = new Set<number>();
  for (const plot of plots) {
    const group = plot.filenumber === null ? undefined : members.get(plot.filenumber);
    if (!group || group.length < 2) {
      entries.push({ kind: "plot", plot });
    } else if (!placed.has(plot.filenumber!)) {
      placed.add(plot.filenumber!);
      entries.push({ kind: "group", filenumber: plot.filenumber!, plots: group });
    }
  }
  return entries;
}
