/**
 * postcss.config.js
 *
 * PostCSS is a tool that transforms CSS with plugins.
 * Next.js uses it automatically to process Tailwind CSS.
 * You do not need to run PostCSS manually — Next.js handles it during build.
 */
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
