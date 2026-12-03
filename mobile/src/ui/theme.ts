export const C = {
  bg: '#080D16', panel: '#111B2A', panel2: '#17243A', line: '#26354A',
  text: '#F2F7FF', muted: '#9BABBF', cyan: '#66DCED', blue: '#579BFF',
  green: '#6EE7BA', amber: '#F5BD67', red: '#FF7486',
};
export function severityColor(value: string) {
  return value === 'critical' ? C.red : value === 'high' ? '#FF9B70' : value === 'warning' ? C.amber : C.cyan;
}
export function dateLabel(value?: string | null) {
  if (!value) return 'Sin datos';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('es', {dateStyle: 'short', timeStyle: 'short'});
}
