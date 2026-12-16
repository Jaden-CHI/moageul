export type LocalFormat = 'hwp' | 'hwpx';
export function safeFileName(value: string, format: LocalFormat): string {
  const base = value.replace(/\.(hwpx?|hml)$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().replace(/[. ]+$/, '');
  return `${base || '새 문서'}.${format}`;
}
export function snapshotStillCurrent(snapshot: { generation: number; revision: number }, current: { generation: number; revision: number }): boolean {
  return snapshot.generation === current.generation && snapshot.revision === current.revision;
}
