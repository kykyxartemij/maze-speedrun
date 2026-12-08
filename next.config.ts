import type { NextConfig } from 'next';

const isBuild = process.env.NODE_ENV === 'production';

const nextConfig: NextConfig = {
  output: 'export',
  assetPrefix: isBuild ? './' : undefined,
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
