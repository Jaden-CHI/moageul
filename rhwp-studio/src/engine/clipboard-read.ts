// Only called after a user explicitly requests Paste. Feed the regular paste pipeline
// so that same-document markers, HWP model and rich HTML keep their usual priority.
export async function readClipboardTransfer(): Promise<DataTransfer> {
  const transfer = new DataTransfer();
  const [item] = await navigator.clipboard.read();
  if (!item) return transfer;
  for (const type of ['text/html', 'text/plain', 'text/rtf']) {
    if (!item.types.includes(type)) continue;
    const blob = await item.getType(type);
    transfer.setData(type, await blob.text());
  }
  // Some office programs also supply a screenshot of the formatted range.
  if (!transfer.getData('text/plain') && item.types.includes('image/png')) {
    const png = await item.getType('image/png');
    transfer.items.add(new File([png], '붙인 그림.png', { type: 'image/png' }));
  }
  return transfer;
}
