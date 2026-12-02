// Kit v54 (D-493 to D-497): one Home icon for the islands, the same markup as iconSvg() in core/icons.ts.
import { ICONS, type IconName } from '../../core/icons.ts';

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={`hi hi-${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}
