export type LayoutInput = {
  id: string;
  startMs: number;
  endMs: number;
};

export type LayoutOutput = LayoutInput & {
  column: number;
  columns: number;
};

function layoutCluster(events: LayoutInput[]): LayoutOutput[] {
  const sorted = [...events].sort((a, b) => a.startMs - b.startMs);
  const columnEnds: number[] = [];
  const placed: { ev: LayoutInput; column: number }[] = [];

  for (const ev of sorted) {
    let col = columnEnds.findIndex((end) => end <= ev.startMs);
    if (col === -1) {
      col = columnEnds.length;
      columnEnds.push(0);
    }
    columnEnds[col] = ev.endMs;
    placed.push({ ev, column: col });
  }

  const total = Math.max(columnEnds.length, 1);
  return placed.map(({ ev, column }) => ({ ...ev, column, columns: total }));
}

/** Assigns side-by-side columns for overlapping events within a day. */
export function layoutOverlapping(events: LayoutInput[]): LayoutOutput[] {
  if (events.length === 0) return [];

  const sorted = [...events].sort((a, b) => a.startMs - b.startMs);
  const clusters: LayoutInput[][] = [];
  let current: LayoutInput[] = [];
  let clusterEnd = 0;

  for (const ev of sorted) {
    if (current.length === 0 || ev.startMs < clusterEnd) {
      current.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.endMs);
    } else {
      clusters.push(current);
      current = [ev];
      clusterEnd = ev.endMs;
    }
  }
  if (current.length > 0) clusters.push(current);

  return clusters.flatMap((cluster) => layoutCluster(cluster));
}
