// Scroll just the panel so a fragment link or history navigation keeps its place in the article.
function reveal(panel: HTMLElement, link: Element | null) {
  if (!link || !panel.clientHeight) return;
  const item = link.getBoundingClientRect(), box = panel.getBoundingClientRect();
  if (item.height && (item.top < box.top || item.bottom > box.bottom)) {
    panel.scrollTop += item.top - box.top - (box.height - item.height) / 2;
  }
}

const menu = document.getElementById("starlight__sidebar");
if (menu) {
  const page = menu.querySelector('a[aria-current="page"]') ?? menu.querySelector("details[open] > summary");
  const group = page?.closest("details");
  const show = () => {
    // Restore the mobile scroll position once the popover is visible, before revealing the link.
    if (menu.clientHeight && menu.dataset.pendingScroll) {
      menu.scrollTop = Number(menu.dataset.pendingScroll);
      delete menu.dataset.pendingScroll;
    }
    reveal(menu, page);
  };
  // Back and Forward can restore the entire document, including manual toggles.
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    delete menu.dataset.pendingScroll;
    for (const item of menu.querySelectorAll("details")) item.open = item === group;
    show();
  });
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
