// Kit v55 (SP-13, D-098): the brand in one place: the slug for file names, the name key and the arch
// mark. The header and the share images both draw from here, so a new name or mark changes one file.
// No web address until a domain is decided.
export const BRAND = {
  slug: 'rifq',
  nameKey: 'siteName' as const,
  // The mark: an outer (decorative, gold on the images) and an inner arch, 32 by 32.
  viewBox: 32,
  outer: 'M6 27V14a10 10 0 0120 0v13',
  inner: 'M11 27V16a5 5 0 0110 0v11',
  stroke: 2.2,
};
