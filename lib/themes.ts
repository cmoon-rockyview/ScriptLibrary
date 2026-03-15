/**
 * lib/themes.ts
 *
 * Metadata for the 6 selectable color themes.
 * The `swatch` is the hex value of accent-600 for each theme, used in the ThemePicker UI.
 * The actual colors come from CSS custom properties in app/globals.css.
 */

export interface Theme {
  id: string;
  name: string;
  /** Approximate accent-600 hex — used for the swatch circle in ThemePicker */
  swatch: string;
}

export const THEMES: Theme[] = [
  { id: 'violet', name: 'Violet', swatch: '#7c3aed' },
  { id: 'ocean',  name: 'Ocean',  swatch: '#2563eb' },
  { id: 'forest', name: 'Forest', swatch: '#059669' },
  { id: 'sunset', name: 'Sunset', swatch: '#ea580c' },
  { id: 'rose',   name: 'Rose',   swatch: '#e11d48' },
  { id: 'indigo', name: 'Indigo', swatch: '#4f46e5' },
];
