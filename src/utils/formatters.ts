const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

export function sanitizeAmount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function formatINR(amount: number): string {
  const safe = sanitizeAmount(amount);
  const absFormatted = INR_FORMATTER.format(Math.abs(safe));
  return safe < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

export function formatTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function isToday(isoString: string): boolean {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function formatRelativeDay(isoString: string): string {
  if (isToday(isoString)) {
    return `Today, ${formatTime(isoString)}`;
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return (
    d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    }) + `, ${formatTime(isoString)}`
  );
}
