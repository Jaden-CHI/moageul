import { substituteCssFontFamily } from '../core/font-substitution.ts';

/** The popup and the PDF iframe do not inherit the editor's font faces.
 * Reuse the editor's already loaded, app-owned blob URLs, never document URLs. */
export function applyPrintFonts(doc: Document): void {
  const css = document.getElementById('rhwp-web-font-faces')?.textContent;
  if (css && !doc.getElementById('rhwp-print-fonts')) {
    const style = doc.createElement('style');
    style.id = 'rhwp-print-fonts';
    style.textContent = css;
    doc.head.append(style);
  }
  const families = new Map<string, string>();
  for (const text of doc.querySelectorAll<SVGTextElement>('.page svg text[font-family]')) {
    const raw = text.getAttribute('font-family')!;
    let resolved = families.get(raw);
    if (!resolved) {
      const prefix = '16px ';
      resolved = substituteCssFontFamily(prefix + raw).slice(prefix.length);
      families.set(raw, resolved);
    }
    if (raw !== resolved) text.setAttribute('font-family', resolved);
  }
}
