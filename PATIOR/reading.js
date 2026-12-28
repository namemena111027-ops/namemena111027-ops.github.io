// Reading controls only. No scroll events or time-based behaviours.
const root = document.documentElement;
const sizes = Array.from(document.querySelectorAll('[data-set]'));
const paper = document.querySelector('#paper');
const toc = document.querySelector('#index');
const openIndex = document.querySelector('.toc-link');
const closeIndex = document.querySelector('#close-index');

function save(key, value) {
  root.dataset[key] = value;
  try {localStorage.setItem('patior-' + key, value)} catch {}
}
function labels() {
  const name = root.dataset.paper === 'night' ? '日讀' : '夜讀';
  paper.textContent = name;
  paper.ariaLabel = name;
  for (const btn of sizes) btn.setAttribute('aria-pressed', String(root.dataset.size === btn.dataset.set));
}
function currentAt(selector, y) {
  const flow = [...document.querySelectorAll(selector)];
  return flow.find(el => el.getBoundingClientRect().bottom > y) || flow.at(-1);
}
function resizeText(size) {
  if (size === root.dataset.size) return;
  const edge = document.querySelector('.running').getBoundingClientRect().bottom;
  const p = currentAt('article p', edge + 8);
  // Keep the chapter start in view if the reader is on its title.
  const page = p.closest('article');
  const ref = page.getBoundingClientRect().top >= edge - 15 ? page : p;
  const oldY = ref.getBoundingClientRect().top;
  save('size',size);
  const dy = ref.getBoundingClientRect().top - oldY;
  if (dy) window.scrollBy({top:dy,behavior:'instant'});
  labels();
}
for (const btn of sizes) btn.addEventListener('click', () => resizeText(btn.dataset.set));
paper.addEventListener('click', () => {
  save('paper',root.dataset.paper === 'night' ? 'day' : 'night');
  labels();
});
labels();
paper.hidden = false;
document.querySelector('.letter').hidden = false;

// Without dialog support the index remains ordinary in-document navigation.
if ('HTMLDialogElement' in window && HTMLDialogElement.prototype.showModal) {
  const panel = document.createElement('dialog');
  panel.setAttribute('aria-labelledby','heading-index');
  panel.id = 'contents';
  panel.append(toc);
  document.body.append(panel);
  closeIndex.hidden = false;
  closeIndex.autofocus = true;
  openIndex.setAttribute('aria-haspopup','dialog');
  openIndex.setAttribute('aria-controls','contents');
  openIndex.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const article = currentAt('article',document.querySelector('.running').getBoundingClientRect().bottom + 64);
    toc.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const link = toc.querySelector('a[href="#' + article.id + '"]');
    link.setAttribute('aria-current','location');
    panel.showModal();
    const itemRect = link.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const top = toc.querySelector('.top-index').getBoundingClientRect().bottom;
    if (itemRect.top < top || itemRect.bottom > panelRect.bottom) {
      panel.scrollTop += itemRect.top - top - (panelRect.bottom - top - itemRect.height) / 2;
    }
  });
  closeIndex.addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (event.target === panel) panel.close();
    else if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey) panel.close();
  });
}
