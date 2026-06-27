export function formatChatListTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);

  if (date >= startOfToday) {
    return date.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  }
  if (date >= startOfYesterday) {
    return 'вчера';
  }
  if (date >= startOfWeek) {
    return date.toLocaleDateString('ru', { weekday: 'short' });
  }
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString('ru', { day: 'numeric', month: 'short' });
  }
  return date.toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' });
}
