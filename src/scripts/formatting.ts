/** Applies a formatting button to the selected text, writing the Markdown so the owner does not have to. */
function format(textarea: HTMLTextAreaElement, kind: string) {
  const { selectionStart: start, selectionEnd: end, value } = textarea;
  const selected = value.slice(start, end);
  const wrap = (before: string, after: string, placeholder: string) => {
    const text = selected || placeholder;
    textarea.setRangeText(`${before}${text}${after}`, start, end, 'select');
    textarea.setSelectionRange(start + before.length, start + before.length + text.length);
  };
  const prefixLines = (prefix: (i: number) => string) => {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const block = value.slice(lineStart, end) || 'Text';
    const updated = block
      .split('\n')
      .map((line, i) => prefix(i) + line.replace(/^(#{1,3} |> |- |\d+\. )/, ''))
      .join('\n');
    textarea.setRangeText(updated, lineStart, Math.max(end, lineStart + block.length), 'select');
  };
  if (kind === 'bold') wrap('**', '**', 'bold text');
  else if (kind === 'italic') wrap('*', '*', 'italic text');
  else if (kind === 'heading') prefixLines(() => '### ');
  else if (kind === 'bullets') prefixLines(() => '- ');
  else if (kind === 'numbers') prefixLines((i) => `${i + 1}. `);
  else if (kind === 'quote') prefixLines(() => '> ');
  else if (kind.startsWith('align-')) {
    const alignment = kind.slice('align-'.length);
    const content = value.replace(/^:::align-(?:left|center|right|justify)\s*\n([\s\S]*?)\n:::\s*$/, '$1');
    const block = `:::align-${alignment}\n${content || 'Text'}\n:::`;
    textarea.value = block;
    textarea.setSelectionRange(block.length, block.length);
  }
  else if (kind === 'link') {
    const url = window.prompt('Web address for the link (starting with https://)');
    if (url) wrap('[', `](${url})`, 'link text');
  }
  textarea.focus();
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-md]');
  const textarea = button?.closest('.text-field')?.querySelector('textarea');
  if (button && textarea) format(textarea, button.dataset.md!);
});
