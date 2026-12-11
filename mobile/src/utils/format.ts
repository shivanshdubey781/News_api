export function relativeTime(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(1, Math.floor(diff / 60_000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export function readingTime(text?: string): string {
  if (!text) return '1 min';
  const words = text.trim().split(/\s+/).length;
  const mins = Math.max(1, Math.ceil(words / 45));
  return `${mins} min`;
}

export function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// Deterministic gradient colors from a string (outlet name)
export function gradientFromString(str: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  const hue2 = (hue + 40) % 360;
  return [`hsl(${hue}, 55%, 35%)`, `hsl(${hue2}, 60%, 20%)`];
}

export function csvFromSources(
  sources: Array<{ outlet: string; url: string; addedAt: string; headline?: string }>,
): string {
  const header = 'Outlet,Headline,URL,Added At\n';
  const rows = sources
    .map(
      (s) =>
        `"${s.outlet}","${s.headline ?? ''}","${s.url}","${new Date(s.addedAt).toLocaleString()}"`,
    )
    .join('\n');
  return header + rows;
}

