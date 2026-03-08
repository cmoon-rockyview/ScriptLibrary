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
  content: [
    // Scan all TypeScript/TSX files in the app and components folders
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      // You can add custom colors, fonts, spacing, etc. here if needed.
      // For MVP we use Tailwind defaults.
    },
  },
  plugins: [],
};

export default config;
