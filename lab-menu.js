// Native <details> remains keyboard/touch usable without script. On older
// Safari this supplies the same scoped single-open behavior as details.name.
(() => {
  const menu = document.getElementById('lab223Menu');
  if (!menu) return;
  const groups = [...menu.children].filter(node => node.matches('details.lab223Group'));
  const scroll = document.getElementById('controlScroll');
  for (const group of groups) {
    group.addEventListener('toggle', () => {
      if (!group.open) return;
      for (const other of groups) if (other !== group) other.open = false;
      // The open card spans the grid. Keep its heading reachable if wrapping
      // hid it; don't move the canvas or reset the scroll on inner disclosures.
      if (!scroll || !group.contains(document.activeElement)) return;
      requestAnimationFrame(() => {
        if (!group.open) return;
        const caption = group.firstElementChild.getBoundingClientRect();
        const viewport = scroll.getBoundingClientRect();
        if (caption.top < viewport.top + 5) scroll.scrollTop -= viewport.top + 5 - caption.top;
        else if (caption.bottom > viewport.bottom - 5) scroll.scrollTop += caption.bottom - viewport.bottom + 5;
      });
    });
  }
})();
