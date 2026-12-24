type Props = Partial<Record<string, string>>;

/** Creates an element with a class, attributes and children. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', attrs: Props = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

export function img(src: string, className = ''): HTMLImageElement {
  return h('img', className, { src: `assets/ui/${src}.png`, alt: '', draggable: 'false' });
}
