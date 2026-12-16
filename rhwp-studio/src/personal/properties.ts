import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';
import type { CharProperties } from '../core/types';

export function mountProperties(root: HTMLElement, services: CommandServices, dispatcher: CommandDispatcher) {
  const { wasm, eventBus, getInputHandler } = services;
  const field = (id: string) => root.querySelector<HTMLInputElement>('#mp-' + id)!;
  const font = root.querySelector<HTMLSelectElement>('#mp-font')!;
  const source = document.querySelector<HTMLSelectElement>('#font-name')!;
  const style = root.querySelector<HTMLSelectElement>('#mp-style')!;
  const size = field('size'), color = field('color'), spacing = field('spacing');
  const buttons = root.querySelectorAll<HTMLButtonElement>('button');
  let open = false, frame = 0, stylesDirty = true, fontsDirty = true;

  const editable = () => {
    const ih = getInputHandler();
    return ih && !ih.isInSeparateCaretSpace() && ih.canFormatOfficeParagraphs() ? ih : null;
  };
  function update() {
    frame = 0;
    const ih = getInputHandler();
    if (!open || !ih) return;
    const allowed = !!editable();
    const object = ih.isInPictureObjectSelection() || ih.isInTableObjectSelection();
    root.querySelector('#mp-target')!.textContent = object ? (ih.isInPictureObjectSelection() ? '그림 선택' : '표 선택')
      : !allowed ? '본문이나 일반 표 셀에서 서식을 변경하세요.' : ih.isInCellSelectionMode() ? '셀 범위 선택'
      : ih.hasSelection() ? '선택한 내용' : ih.isInTable() ? '표 안의 문단' : '현재 문단';
    root.querySelectorAll('fieldset').forEach(f => { f.hidden = object; f.disabled = !allowed; });
    const chars = allowed ? ih.getCharProperties() : {};
    const para = allowed ? ih.getParaProperties() : {};
    buttons.forEach(button => {
      const { prop, align, run } = button.dataset;
      if (run) {
        const special = run === 'insert:picture-props' || run === 'format:object-properties' || run === 'table:cell-props';
        button.hidden = special ? !dispatcher.isEnabled(run) : object;
        button.disabled = (!allowed && !special) || !dispatcher.isEnabled(run);
      } else {
        const pressed = prop ? chars[prop as keyof CharProperties] : para.alignment === align;
        button.setAttribute('aria-pressed', String(!!pressed));
      }
    });
    if (!allowed) return;
    if (stylesDirty) {
      style.replaceChildren(...wasm.getStyleList().filter(s => s.type === 0).map(s => new Option(s.name, String(s.id))));
      stylesDirty = false;
    }
    if (fontsDirty) {
      font.replaceChildren(...Array.from(source.children, child => child.cloneNode(true)));
      fontsDirty = false;
    }
    if (document.activeElement !== font) font.value = source.value || chars.fontFamily || '';
    if (document.activeElement !== style) style.value = String(ih.getCurrentStyleId());
    if (document.activeElement !== size) size.value = chars.fontSize ? String(chars.fontSize / 100) : '';
    if (document.activeElement !== color) color.value = chars.textColor || '#000000';
    if (document.activeElement !== spacing) {
      spacing.value = para.lineSpacingType === 'Percent' ? String(para.lineSpacing ?? '') : '';
      spacing.placeholder = spacing.value ? '' : '비율로 변경';
    }
  }
  function schedule() {
    if (open && !frame) frame = requestAnimationFrame(update);
  }
  new MutationObserver(() => { fontsDirty = true; schedule(); }).observe(source, { childList: true, subtree: true });
  for (const name of ['cursor-format-changed', 'cursor-para-changed', 'cursor-style-changed', 'styles-changed',
    'history-jumped', 'cell-selection-updated', 'picture-object-selection-changed', 'table-object-selection-changed',
    'document-changed', 'document-swapped', 'cursor-rect-updated', 'document-mutated', 'command-state-changed']) {
    eventBus.on(name, () => {
      if (['styles-changed', 'history-jumped', 'document-swapped'].includes(name)) stylesDirty = true;
      schedule();
    });
  }

  function change(action: (ih: NonNullable<ReturnType<typeof editable>>) => void) {
    const ih = editable();
    if (!ih) return;
    action(ih);
    ih.focus();
    schedule();
  }
  font.onchange = () => change(() => {
    // Reuse the toolbar's language-specific font mapping and font set support.
    source.value = font.value;
    source.dispatchEvent(new Event('change', { bubbles: true }));
  });
  style.onchange = () => change(ih => ih.applyStyle(Number(style.value)));
  color.onchange = () => change(() => eventBus.emit('format-char', { textColor: color.value }));
  size.onchange = () => change(() => {
    if (size.value && size.validity.valid) eventBus.emit('format-char', { fontSize: Math.round(size.valueAsNumber * 100) });
  });
  spacing.onchange = () => change(ih => {
    if (spacing.value && spacing.validity.valid) ih.setLineSpacing(spacing.valueAsNumber);
  });
  for (const input of [size, spacing]) {
    input.onkeydown = e => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); getInputHandler()?.focus(); schedule(); }
    };
    input.onblur = schedule;
  }
  buttons.forEach(button => button.onclick = () => {
    const { prop, align, run } = button.dataset;
    if (run) { dispatcher.dispatch(run); schedule(); return; }
    change(() => dispatcher.dispatch(prop ? 'format:' + prop : 'format:align-' + align));
  });
  return (visible: boolean) => { open = visible; schedule(); };
}
