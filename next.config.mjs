/**
 * next.config.mjs
 *
 * Next.js configuration file.
 * This is where you can customize how Next.js builds and runs your application.
 *
 * For this MVP, we keep the config minimal — the defaults work well for Vercel deployment.
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  // reactStrictMode helps catch bugs by rendering components twice in development.
  // It is recommended to keep this enabled.
  reactStrictMode: true,
};

export default nextConfig;
