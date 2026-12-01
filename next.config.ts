import type { NextConfig } from "next";

const isProductionHttps =
  process.env.NODE_ENV === "production" &&
  (process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") || process.env.APP_BASE_URL?.startsWith("https://"));

const baselineSecurityHeaders = [
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=(), fullscreen=(self)",
  },
  ...(isProductionHttps
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
];

const privateRouteHeaders = [
  {
    key: "Cache-Control",
    value: "no-store",
  },
  {
    key: "X-Robots-Tag",
    value: "noindex,nofollow",
  },
];

const privateRouteSources = [
  "/api/:path*",
  "/claims/:path*",
  "/leads/:path*",
  "/money/:path*",
  "/office-resources/:path*",
  "/reports/:path*",
  "/settings/:path*",
  "/start/:path*",
  "/status/:path*",
  "/system/:path*",
  "/today",
  "/login",
  "/feedback",
  "/forgot-password",
  "/reset-password",
  "/accept-invite",
  "/early-access",
];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Declarations uploads use the same 25 MB office file limit as other claim documents.
      bodySizeLimit: "26mb",
    },
  },
  async redirects() {
    return [
      {
        source: "/founding",
        destination: "/founding-public-adjuster-offices",
        permanent: true,
      },
      {
        source: "/register",
        destination: "/signup",
        permanent: true,
      },
      {
        source: "/google-sitemap.xml",
        destination: "/sitemap.xml",
        permanent: true,
      },
      {
        source: "/resources/keep-improve-or-choose-a-provider",
        destination: "/resources/ai-and-your-claims-software",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: baselineSecurityHeaders,
      },
      ...privateRouteSources.map((source) => ({
        source,
        headers: privateRouteHeaders,
      })),
    ];
  },
};

export default nextConfig;
