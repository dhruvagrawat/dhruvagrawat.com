// Enforced now: rules that can't block any content the site loads.
const enforcedCsp = ["frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'"].join("; ")

// Report-only for now: the tools load sample media, weather/currency APIs and Google Fonts from
// other origins, so watch the browser console for violations before enforcing this.
const fullCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https://www.openstreetmap.org",
  enforcedCsp,
].join("; ")

const securityHeaders = [
  { key: "Content-Security-Policy", value: enforcedCsp },
  { key: "Content-Security-Policy-Report-Only", value: fullCsp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  // camera, mic and screen capture stay available to this site for the recorder tools
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(self), payment=(), usb=(), browsing-topics=()" },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  // Keep this ON. Vercel's Image Optimization is billed per source image, and this site
  // already ships pre-sized WebP files (scripts/optimize-photos.py), so it would only cost
  // money. Use plain <img> or next/image — both serve the files as-is.
  images: {
    unoptimized: true,
  },

  // Let browsers and Vercel's CDN keep images for 30 days instead of re-checking on every
  // visit, so returning visitors cost (almost) no bandwidth.
  async headers() {
    const longCache = [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }]
    return [
      { source: "/:path*", headers: securityHeaders },
      ...["/photography/:path*", "/summit/:path*", "/travel/countries-110m.json", "/images/:path*", "/payments/:path*", "/recipe-photos/:path*"].map(
        (source) => ({ source, headers: longCache })
      ),
    ]
  },
 
  // Friendly aliases → the real URLs (permanent, so search engines consolidate them)
  async redirects() {
    return [
      { source: "/recipes", destination: "/resipy", permanent: true },
      { source: "/recipes/:slug", destination: "/resipy/:slug", permanent: true },
      { source: "/blog", destination: "/blogs", permanent: true },
      { source: "/blog/:slug", destination: "/blogs/:slug", permanent: true },
      { source: "/more", destination: "/tools", permanent: true },
    ]
  },

  eslint: {
    ignoreDuringBuilds: true,
  },
}

export default nextConfig