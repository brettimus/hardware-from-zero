// Filters any list: [data-filter] buttons set a group, the search box matches text.
const root = document.querySelector<HTMLElement>('[data-filterable]');
if (root) {
  const items = [...root.querySelectorAll<HTMLElement>('[data-group]')];
  const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const box = document.querySelector<HTMLInputElement>('.filters input');
  const count = document.querySelector<HTMLElement>('[data-count]');
  let group = '';
  const apply = () => {
    const words = (box?.value ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const item of items) {
      const text = item.textContent!.toLowerCase();
      const ok = (!group || item.dataset.group!.split('|').includes(group)) && words.every((w) => text.includes(w));
      item.hidden = !ok;
      if (ok) shown++;
    }
    if (count) count.textContent = shown ? `${shown} shown` : 'Nothing matches. Clear the search or choose another group.';
  };
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      group = chip.dataset.filter!;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      apply();
    }),
  );
  box?.addEventListener('input', apply);
  apply();
}
