/**
 * In a preview, takes the page's scrollbar away (the page still scrolls).
 * Phones and tablets draw theirs over the page, while a desktop browser's
 * takes its width from the layout.
 */
export function hidePageScrollbar(): void {
  const style = document.createElement('style')
  style.textContent = ':root { scrollbar-width: none !important }'
  document.head.appendChild(style)
}
