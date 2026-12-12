// Text with formulas between $…$ (TeX). The formulas are typeset by KaTeX (kept with the app, js/vendor/katex) once it has
// loaded; before that they show as their TeX source without the $ signs. Used by the Quiz and the Under the hood captions.
export function setMathText(el, text) {
  const key = text + (window.katex ? '\u0001k' : '');
  if (el.dataset.mathSrc === key) return;
  el.dataset.mathSrc = key; el.dataset.mathText = text;
  if (!text.includes('$')) { el.textContent = text; return; }
  el.textContent = '';
  for (const part of text.split(/(\$[^$]+\$)/)) {
    if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
      const span = document.createElement('span'), tex = part.slice(1, -1);
      if (window.katex) { try { window.katex.render(tex, span, { throwOnError: false }); } catch { span.textContent = tex; } } else span.textContent = tex;
      el.append(span);
    } else if (part) el.append(part);
  }
}
/** Typeset every leaf element under root whose text holds $…$ (for text that another module sets with textContent). */
export function typesetLeaves(root) {
  for (const el of root.querySelectorAll('p, figcaption, h2, h3, li')) {
    if (!el.firstElementChild && /\$[^$]+\$/.test(el.textContent)) setMathText(el, el.textContent);
    else if (el.firstElementChild && el.dataset.mathText && window.katex && !el.dataset.mathSrc.endsWith('\u0001k')) setMathText(el, el.dataset.mathText);   // our source shown before KaTeX loaded: typeset it now
  }
}
