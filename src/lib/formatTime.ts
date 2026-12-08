export function formatTime(ms: number): string {
  const centis = Math.floor(ms / 10);
  const min = Math.floor(centis / 6000);
  const sec = ((centis % 6000) / 100).toFixed(2);
  return min ? `${min}:${sec.padStart(5, '0')}` : sec;
}
