/** Settings › Appearance › Animations (mockup v18, A5): all, only alerts, or none. Kept in this
 * browser; every card on the page follows it at once. */
export type Animations = 'all' | 'alerts' | 'none';
const KEY = 'homemanager-animations';
const valid = (value: unknown): Animations => (value === 'alerts' || value === 'none' ? value : 'all');
let current: Animations = 'all';
try {
  current = valid(localStorage.getItem(KEY));
} catch {
  /* Page-only preference. */
}
export const animations = (): Animations => current;
export function setAnimations(value: Animations): void {
  current = valid(value);
  try {
    localStorage.setItem(KEY, current);
  } catch {
    /* Keep it for this page. */
  }
  document.dispatchEvent(new CustomEvent('homemanager-animations-change', { detail: current }));
}
/** The shell carries the choice; its styles stop what is not wanted. */
export function applyAnimations(shell: Element | null): void {
  shell?.setAttribute('data-anim', current);
}
export const animationStyles = `
.shell[data-anim=none] *,.shell[data-anim=none] *::before,.shell[data-anim=none] *::after{animation:none!important}
.shell[data-anim=alerts] .marker:not([data-alert]) *,.shell[data-anim=alerts] .attached *{animation:none!important}
`;
