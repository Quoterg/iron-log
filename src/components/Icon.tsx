// The app's own line icons (M80), 24×24, drawn with currentColor: no icon font, no text characters
// standing in for icons (they look different on every phone).
const PATHS = {
  back: 'M20 12H5m6-6-6 6 6 6',
  left: 'm14.5 6-6 6 6 6',
  right: 'm9.5 6 6 6-6 6',
  down: 'm6 9.5 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  close: 'm6.5 6.5 11 11m0-11-11 11',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  // Round caps make a dot of a line without length.
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  diary: 'M6.5 4h11A1.5 1.5 0 0 1 19 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-13A1.5 1.5 0 0 1 6.5 4ZM8.5 9h7M8.5 13h7M8.5 16.5h4',
  nutrients: 'M5 20v-7M12 20V4M19 20v-10',
  body: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 11a4.5 4.5 0 0 1 8 0ZM12 11l1.2-2',
  settings: 'M4 7h9M18.5 7H20M4 17h1.5M11 17h9M18.4 7a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0ZM10.8 17a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0Z',
};

export const Icon = ({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg class="icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width={name === 'more' ? 3 : 1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
