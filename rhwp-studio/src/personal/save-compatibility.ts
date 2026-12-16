import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { HwpDocument } from '@wasm/rhwp.js';
import type { LocalFormat } from './save-policy';

interface RenderNode {
  type: string;
  text?: string;
  row?: number;
  col?: number;
  bbox?: { x: number; y: number; w: number; h: number };
  children?: RenderNode[];
}

// A font metric near a rounding boundary can move a glyph by one pixel.
// Compare actual coordinates, preserving line, cell and object boundaries.
function sameLayout(a: RenderNode, b: RenderNode): boolean {
  if (a.type !== b.type || a.text !== b.text || a.row !== b.row || a.col !== b.col) return false;
  if (a.bbox && b.bbox) {
    for (const key of ['x', 'y', 'w', 'h'] as const) {
      if (Math.abs(a.bbox[key] - b.bbox[key]) > 1) return false;
    }
  } else if (a.bbox !== b.bbox) return false;
  const left = a.children ?? [], right = b.children ?? [];
  return left.length === right.length && left.every((child, i) => sameLayout(child, right[i]));
}

function imageDigests(doc: HwpDocument, pages: number) {
  const keys = new Set<string>();
  for (let p = 0; p < pages; p++) {
    for (const k of JSON.parse(doc.getPageSourceImageKeys(p)).keys) keys.add(k);
  }
  const hashes = new Set<string>();
  for (const key of keys) hashes.add(bytesToHex(blake3(doc.getSourceImageBytes(key))));
  return [...hashes].sort().join(',');
}

// IDs can be renumbered by other editors. Preserve document order and repeated names.
function formContents(doc: HwpDocument) {
  const fields: Array<{
    fieldType: string; cellField: boolean; name: string; guide: string; value: string;
  }> = JSON.parse(doc.getFieldList());
  return JSON.stringify(fields.filter(f => f.fieldType === 'clickhere' && !f.cellField)
    .map(f => [f.name, f.guide, f.value]));
}

export function compareCopy(active: HwpDocument, copy: HwpDocument, format: LocalFormat) {
  if (copy.getSourceFormat() !== format) throw new Error('저장본의 실제 파일 형식이 다릅니다.');
  const changed: string[] = [];
  if (active.getTextFileUnicode() !== copy.getTextFileUnicode()) changed.push('본문');
  if (active.getSectionCount() !== copy.getSectionCount()) changed.push('구역 수');
  if (formContents(active) !== formContents(copy)) changed.push('누름틀 이름·안내문·입력값');
  const a = JSON.parse(active.getObjectCount()), b = JSON.parse(copy.getObjectCount());
  for (const [key, name] of Object.entries({tables:'표', pictures:'그림', textBoxes:'글상자'})) {
    if (a[key] !== b[key]) changed.push(`${name} ${a[key]}개 → ${b[key]}개`);
  }
  const before = active.pageCount(), after = copy.pageCount();
  if (imageDigests(active, before) !== imageDigests(copy, after)) changed.push('그림 데이터');
  const pages: number[] = [];
  for (let i = 0; i < Math.min(before, after); i++) {
    if (!sameLayout(JSON.parse(active.getPageRenderTree(i)), JSON.parse(copy.getPageRenderTree(i)))) pages.push(i+1);
  }
  const layout: string[] = [];
  if (before !== after) layout.push(`저장 전 ${before}쪽 → 다시 열면 ${after}쪽입니다.`);
  if (pages.length) {
    const list = pages.slice(0, 6).join(', ') + '쪽' + (pages.length > 6 ? ` 외 ${pages.length-6}쪽` : '');
    layout.push(`다시 열면 ${list}의 배치가 달라질 수 있습니다.`);
  }
  return { changed, layout };
}
