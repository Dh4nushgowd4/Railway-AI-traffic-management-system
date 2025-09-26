/** @type {import('next').NextConfig} */
const isExport = process.env.NEXT_OUTPUT === 'export';

const nextConfig = {
  // Only enable static export when explicitly requested
  ...(isExport ? { output: 'export' } : {}),
  trailingSlash: true,
  images: { unoptimized: true },
  experimental: { outputFileTracingRoot: undefined }
};

module.exports = nextConfig;