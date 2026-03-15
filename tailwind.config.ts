/**
 * tailwind.config.ts
 *
 * Tailwind CSS configuration.
 * Tailwind CSS is a utility-first CSS framework — instead of writing custom CSS classes,
 * you apply pre-built classes directly in your HTML/JSX (e.g. "bg-blue-500 text-white p-4").
 *
 * The `content` array tells Tailwind which files to scan for class names.
 * Only classes found in these files will be included in the final CSS bundle.
 */
import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    // Scan all TypeScript/TSX files in the app and components folders
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Accent color scale backed by CSS custom properties — changes with the active theme.
        // Use like any Tailwind color: bg-accent-600, text-accent-400, hover:bg-accent-700, etc.
        // Opacity modifiers (bg-accent-600/30) work because values are raw RGB triplets.
        accent: {
          50:  'rgb(var(--accent-50)  / <alpha-value>)',
          100: 'rgb(var(--accent-100) / <alpha-value>)',
          200: 'rgb(var(--accent-200) / <alpha-value>)',
          300: 'rgb(var(--accent-300) / <alpha-value>)',
          400: 'rgb(var(--accent-400) / <alpha-value>)',
          500: 'rgb(var(--accent-500) / <alpha-value>)',
          600: 'rgb(var(--accent-600) / <alpha-value>)',
          700: 'rgb(var(--accent-700) / <alpha-value>)',
          800: 'rgb(var(--accent-800) / <alpha-value>)',
          900: 'rgb(var(--accent-900) / <alpha-value>)',
          950: 'rgb(var(--accent-950) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
};

export default config;
