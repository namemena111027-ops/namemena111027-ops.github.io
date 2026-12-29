/* PATIOR — motion is a view of the current reading position. No scroll interception. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.running .bound');
  const book = document.querySelector('main');
  const articles = [...book.querySelectorAll('article')];
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => x * x * (3 - 2 * x);
  const gate = (x, a, b) => ease(clamp((x - a) / (b - a)));
  const topOf = el => el.getBoundingClientRect().top;
  let dirty = true, frame = 0, bottom = 0, cues = [], layout;
  const contrasts = new Set(['p03-13','p07-06','p08-06','p09-02','p10-03',
    'p15-06','p16-04','p21-01','p22-05']);
  let opening = !location.hash && window.scrollY <= 1 && !document.hidden &&
    !reduced.matches && performance.now() < 1100;
  const started = performance.now();

  // Only these inline properties belong to this script. Remove them at rest.
  function set(el, key, n) {
    if (n === null) {
      el.style.removeProperty(key);
      if (!el.style.length) el.removeAttribute('style');
    } else {
      el.style.setProperty(key, n.toFixed(5));
    }
  }

  // Restore one reading point only when a different column width reflows the
  // page. Height-only toolbar changes, new fragment links and scroll events
  // never pull the reader back. Positions are in document coordinates.
  function readingPoint(width) {
    if (!layout || layout.width === width || layout.y < 2 || layout.hash !== location.hash) return;
    if (layout.y >= bottom - 2) return {end:true};
    const eye = layout.y + layout.eye;
    let hit = layout.blocks[0];
    for (const block of layout.blocks) {
      if (block.top > eye) break;
      hit = block;
    }
    return {el:hit.el, ratio:clamp((eye - hit.top) / Math.max(1,hit.height))};
  }
  // Geometry is read in one pass, independent of the animated layer. The article
  // owns the entry point even when its desktop heading has become sticky.
  function measure(y) {
    const root = document.documentElement;
    const height = root.clientHeight;
    const width = root.clientWidth;
    const point = readingPoint(width);
    const blocks = [];
    const mast = header.getBoundingClientRect().height;
    const view = Math.max(1, height - mast);
    bottom = Math.max(0, root.scrollHeight - height);
    cues = [];
    const eye = mast + .46 * view;
    function cue(el, kind, top, start, finish, order = 0) {
      const from = top - mast - start * view;
      const to = Math.min(bottom, top - mast - finish * view);
      cues.push({el, kind, from, span:Math.max(1, to - from), order});
    }
    for (const article of articles) {
      const heading = article.querySelector('h2');
      const first = article === articles[0];
      const base = y + topOf(article) + article.clientTop + parseFloat(getComputedStyle(article).paddingTop);
      blocks.push({el:heading, top:base, height:heading.offsetHeight});
      const title = heading.querySelector('.title');
      const lineTop = base + topOf(title) - topOf(heading);
      const lines = [...title.children];
      cue(heading.querySelector('.chapter'), 'rule', base, 1, .72, first ? -1 : 0);
      lines.forEach((line, i) => {
        const top = lineTop + line.offsetTop - lines[0].offsetTop;
        cue(line, 'title', top, 1, .58, first ? i + 1 : 0);
      });

      const phrases = article.querySelectorAll('p:not(.clauses):not(.verses), .clauses>span, .verses>span');
      for (const p of phrases) {
        // A voice can be translated, so measure it against its static text
        // container using layout offsets, never the translated viewport rect.
        const top = p.classList.contains('voice') && p.offsetParent
          ? y + topOf(p.offsetParent) + p.offsetParent.clientTop + p.offsetTop
          : y + topOf(p);
        blocks.push({el:p, top, height:p.offsetHeight});
        cue(p, 'text', top, 1, p.classList.contains('voice') ? .66 : .76);
      }
      for (const pair of article.querySelectorAll('.pairs')) {
        const box = pair.getBoundingClientRect();
        cue(pair, 'rule', y + box.top, .98, .70 - Math.min(.38,box.height / view));
      }
      // Group marks by sentence. Distinct lines use their own printed positions.
      for (const p of article.querySelectorAll('p')) {
        const marks = p.querySelectorAll('b');
        if (!marks.length) continue;
        if (contrasts.has(p.id)) {
          const top = y + topOf(marks[0]);
          const gap = Math.max(0, topOf(marks[1]) - topOf(marks[0]));
          cue(marks[0], 'first', top, .91, .40 - gap / view);
          cue(marks[1], 'second', top, .91, .40 - gap / view);
        } else {
          marks.forEach((mark, i) => {
            const beat = i * .043;
            cue(mark, 'ink', y + topOf(mark), .87 - beat, .62 - beat);
          });
        }
      }
    }
    layout = {blocks,width,eye,y,hash:location.hash};
    dirty = false;
    if (point) {
      const block = blocks.find(b => b.el === point.el);
      const target = point.end ? bottom : block.top + block.height * point.ratio - eye;
      const next = Math.max(0,Math.min(bottom,Math.round(target)));
      if (Math.abs(next - y) > 1) {
        window.scrollTo(0,next);
        return next;
      }
    }
    return y;
  }

  function paint(c, x) {
    const el = c.el;
    switch (c.kind) {
      case 'title':
        // Ease out the vertical movement before the coral finishes passing.
        set(el, '--rest', x === 1 ? null : (1 - x) ** 3 * (1 + 3 * x));
        set(el, '--wash', x === 1 ? null : 1 - gate(x,.08,1));
        break;
      case 'text':
        set(el, '--edge', x === 1 ? null : 1 - ease(x));
        break;
      case 'rule':
        set(el, '--rule', x === 1 ? null : ease(x));
        break;
      default: {
        let mark = ease(x);
        if (c.kind === 'first') mark = gate(x,0,.27) * (1 - gate(x,.40,.76));
        if (c.kind === 'second') mark = gate(x,.49,.90);
        set(el, '--inked', mark || null);
      }
    }
  }

  function clear(c) {
    if (!c.el.hasAttribute('style')) return;
    if (c.kind === 'title') {
      set(c.el,'--rest',null);
      set(c.el,'--wash',null);
    } else {
      set(c.el,c.kind === 'rule' ? '--rule' : c.kind === 'text' ? '--edge' : '--inked',null);
    }
  }
  function render(now) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    let y = Math.max(0, window.scrollY);
    if (dirty) y = measure(y);
    layout.y = y;
    layout.hash = location.hash;
    if (opening && (now - started >= 940 || y > innerHeight)) opening = false;
    const pos = Math.min(bottom, y);
    set(header, '--read', bottom ? pos / bottom : 0);
    for (const c of cues) {
      // No layer, opacity or transform is required for a distant chapter.
      const outside = pos < c.from - 48;
      let x = outside ? -1 : clamp((pos - c.from) / c.span);
      if (!outside && opening && c.order) {
        const delay = c.order < 0 ? 0 : 100 * c.order;
        x *= clamp((now - started - delay) / (c.order < 0 ? 490 : 730));
      }
      if (c.last !== x) {
        c.last = x;
        if (outside) clear(c);
        else paint(c, x);
      }
    }
    if (opening) request();
  }

  function request() {
    if (!frame && !document.hidden && !reduced.matches) frame = requestAnimationFrame(render);
  }
  function resize() { dirty = true; request(); }
  function suspend() {
    opening = false;
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function preference() {
    suspend();
    if (reduced.matches) {
      for (const c of cues) clear(c);
      layout = undefined;
      cues = [];
      set(header, '--read', null);
    } else resize();
  }
  window.addEventListener('scroll', request, {passive:true});
  window.addEventListener('resize', resize, {passive:true});
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resize);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resize());
  if (reduced.addEventListener) reduced.addEventListener('change', preference);
  else reduced.addListener(preference);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(book);
    observer.observe(header);
  }
  if (document.fonts) document.fonts.ready.then(resize);
  request();
})();
