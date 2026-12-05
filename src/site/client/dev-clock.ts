// Kit v57 (D-624 check, D-579 check): a clock shift for development builds only, set on
// /dev/clock/ for this tab (sessionStorage), so a Friday or another hour can be checked on a phone.
// In a release build __RIFQ_DEV__ is false and this is the plain clock.
declare const __RIFQ_DEV__: boolean | undefined;
const DEV = typeof __RIFQ_DEV__ !== 'undefined' && __RIFQ_DEV__;
export const DEV_SHIFT_KEY = 'rifq.devShift';
export function devShift(): number {
  if (!DEV) return 0;
  try { const v = Number(sessionStorage.getItem(DEV_SHIFT_KEY)); return Number.isFinite(v) ? v : 0; } catch { return 0; }
}
export const devNow = (): Date => (DEV ? new Date(Date.now() + devShift()) : new Date());
