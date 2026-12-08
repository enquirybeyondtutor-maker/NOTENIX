/** @type {import('next').NextConfig} */
const BACKEND = process.env.BACKEND_URL || "https://notenix-eu.onrender.com"; // Frankfurt, next to the Neon database in London

// schools.notenix.com itself is routed in middleware.ts.
const SCHOOLS_SITE = "https://schools.notenix.com";

const nextConfig = {
  async redirects() {
    // India exam pages were removed (Nov 2026); send old links and search results home.
    return [
      ...["jee", "neet", "cbse", "icse"].map((s) => ({ source: `/${s}`, destination: "/", permanent: true })),
      // Notenix for Schools lives on its own address; the page on the main site forwards there.
      { source: "/schools/:path*", has: [{ type: "host", value: "(www\\.)?notenix\\.com" }],
        destination: `${SCHOOLS_SITE}/:path*`, permanent: false },
    ];
  },
  async rewrites() {
    // Same-origin proxy: browser calls /api/* on notenix.com, Next forwards to Render.
    // This eliminates CORS entirely.
    return [{ source: "/api/:path*", destination: `${BACKEND}/:path*` }];
  },
};

module.exports = nextConfig;
