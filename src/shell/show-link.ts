/** "Show link" (#95), per browser: never (default, as mockup v17: the plan shows no «not linked» dots
 * outside editing), only unlinked symbols, or always. */
export type ShowLink = 'never' | 'unlinked' | 'always';
const KEY = 'homemanager:show-link';
export function showLink(): ShowLink {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'unlinked' || value === 'always' ? value : 'never';
  } catch {
    return 'never';
  }
}
export function setShowLink(value: string): void {
  try {
    localStorage.setItem(KEY, value === 'unlinked' || value === 'always' ? value : 'never');
  } catch {
    /* The default stays. */
  }
  document.dispatchEvent(new CustomEvent('homemanager-show-link'));
}
/** Every card on the page follows the choice at once. */
export function applyShowLink(shell: Element | null): void {
  shell?.setAttribute('data-show-link', showLink());
}
