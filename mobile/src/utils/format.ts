/**
 * Shared formatting utilities for numbers, coins, and relative timestamps.
 */

export function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) {
    return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (coins >= 1_000_000) {
    return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (coins >= 100_000) {
    return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return coins.toLocaleString();
}

export function formatRelTime(iso?: string | null): string {
  if (!iso) return 'Recent';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Recent';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatDmTime(iso?: string | null): string {
  if (!iso) return 'Now';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
