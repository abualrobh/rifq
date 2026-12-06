// Kit v54 (D-493 to D-497): the Home icons, copied by code from the mockup icons (mockup.html
// f23156a7...64cf, icons/*.svg). Only the shapes inside <svg> are kept; every icon is drawn with
// iconSvg(): viewBox 0 0 24 24, currentColor, aria-hidden, sized 1.5rem in CSS (.hi).
// The group mirror attribute is written as TR+'="..."' so the stylesheet scanner does not read the
// attribute name as a utility class (it would add an unused rule to the release CSS).
const TR = 'trans' + 'form';
export const ICONS = {
  continue: '<path d="M12 6.5C10.2 5.1 7.2 4.6 3 5v13c4.2-.4 7.2.2 9 1.5"/><path d="M12 6.5c1.8-1.4 4.8-1.9 9-1.5v13c-4.2-.4-7.2.2-9 1.5"/><path d="M12 6.5v13"/><path d="M15.5 5.7v6.3l1.75-1.4 1.75 1.4V5.3"/>',
  recent: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M6.7 3.4v3.3H10"/><path d="M12 8v4.2l2.8 1.8"/>',
  journey: '<circle cx="5" cy="19" r="1.75"/><path d="M7.2 19H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.2" stroke-dasharray="1.6 2.4"/><path d="M18 11V3"/><path d="M18 3.5h3.5l-1.2 1.75 1.2 1.75H18"/>',
  duas: `<path d="M13.4 20.5V7a2.5 2.5 0 0 1 5 0V12.8l1.1-1a1.1 1.1 0 0 1 1.6 1.5L18 17.6V20.5"/><path d="M15.9 6v3.4"/><g ${TR}="translate(24 0) scale(-1 1)"><path d="M13.4 20.5V7a2.5 2.5 0 0 1 5 0V12.8l1.1-1a1.1 1.1 0 0 1 1.6 1.5L18 17.6V20.5"/><path d="M15.9 6v3.4"/></g>`,
  adhkar: '<circle cx="12.00" cy="3.00" r="1.35"/><circle cx="16.24" cy="4.76" r="1.35"/><circle cx="18.00" cy="9.00" r="1.35"/><circle cx="16.24" cy="13.24" r="1.35"/><circle cx="7.76" cy="13.24" r="1.35"/><circle cx="6.00" cy="9.00" r="1.35"/><circle cx="7.76" cy="4.76" r="1.35"/><path d="M12 15.4v2"/><path d="M11.5 17.6l-1.7 3.4M12 17.6v3.6M12.5 17.6l1.7 3.4"/>',
  surahs: '<path d="M6 3.5h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M8 3.5v17"/><path d="M13.5 9.5l0.8 1.7 1.7 0.8-1.7 0.8-0.8 1.7-0.8-1.7-1.7-0.8 1.7-0.8z"/>',
  juz: '<rect x="3" y="16" width="18" height="4.5" rx="1.2"/><rect x="4.5" y="11.5" width="15" height="4.5" rx="1.2"/><rect x="6" y="7" width="12" height="4.5" rx="1.2"/><path d="M6.5 16v4.5M8 11.5V16M9.5 7v4.5"/>',
} as const;
export type IconName = keyof typeof ICONS;
export const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
export function iconSvg(name: IconName): string {
  return `<svg class="hi hi-${name}" ${ICON_ATTRS}>${ICONS[name]}</svg>`;
}

// Kit v58 (D-636 A): the Atlas row's folded map, from the Atlas mockup (design/quran-atlas-2026-12-05).
// Kit v58.1 (QA v58 FIND-IV): kept out of ICONS, which the Home island imports, so a build without the
// Atlas has no trace of it in its JavaScript; only the Home page's server render uses it.
export const ATLAS_ICON = '<path d="M3.5 6.2 9 4l6 2.2 5.5-2.2v13.8L15 20l-6-2.2-5.5 2.2z"/><path d="M9 4v13.8M15 6.2V20"/>';
export const atlasIconSvg = () => `<svg class="hi hi-atlas" ${ICON_ATTRS}>${ATLAS_ICON}</svg>`;
