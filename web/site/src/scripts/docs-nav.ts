// Starlight restores the previous menu position, even when the new page is outside it.
// Scroll just the panel so a fragment link or history navigation keeps its place in the article.
function reveal(panel: HTMLElement, link: Element | null) {
  if (!link || !panel.clientHeight) return;
  const item = link.getBoundingClientRect(), box = panel.getBoundingClientRect();
  if (item.height && (item.top < box.top || item.bottom > box.bottom)) {
    panel.scrollTop += item.top - box.top - (box.height - item.height) / 2;
  }
}

const menu = document.getElementById("starlight__sidebar");
const page = menu?.querySelector('a[aria-current="page"]');
if (menu && page) {
  const group = page.closest("details");
  if (group) group.open = true;
  const show = () => reveal(menu, page);
  // A mobile popover has no height until the reader opens it.
  new ResizeObserver(show).observe(menu);
  document.fonts.ready.then(show);
}

const sections = document.querySelector<HTMLElement>(".right-sidebar");
const toc = sections?.querySelector("starlight-toc");
if (sections && toc) {
  // Follow Starlight's section observer instead of computing a second active heading.
  const show = () => reveal(sections, toc.querySelector('a[aria-current="true"]'));
  new MutationObserver(show).observe(toc, { subtree: true, attributeFilter: ["aria-current"] });
  new ResizeObserver(show).observe(sections);
  document.fonts.ready.then(show);
}
