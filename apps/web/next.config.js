/** @type {import('next').NextConfig} */
const withPWA = require('next-pwa')({
    dest: 'public',
    register: true,
    skipWaiting: true,
    disable: process.env.NODE_ENV === 'development',
    runtimeCaching: [
        {
            urlPattern: /^https:\/\/api\.intelliwave\.app\/.*/,
            handler: 'NetworkFirst',
            options: {
                cacheName: 'api-cache',
                expiration: {
                    maxEntries: 100,
                    maxAgeSeconds: 60 * 60,
                },
            },
        },
        {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/,
            handler: 'CacheFirst',
            options: {
                cacheName: 'image-cache',
                expiration: {
                    maxEntries: 200,
                    maxAgeSeconds: 60 * 60 * 24 * 30,
                },
            },
        },
    ],
});

const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    compress: true,

    // Output as standalone for Docker
    output: 'standalone',

    // Image optimization
    images: {
        domains: [
            'localhost',
            'api.intelliwave.app',
            'cdn.intelliwave.app',
            'intelliwave.app',
        ],
        formats: ['image/avif', 'image/webp'],
        deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
        imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    },

    // Security headers
    async headers() {
        return [
            {
                source: '/(.*)',
                headers: [
                    {
                        key: 'X-DNS-Prefetch-Control',
                        value: 'on',
                    },
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=63072000; includeSubDomains; preload',
                    },
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff',
                    },
                    {
                        key: 'X-Frame-Options',
                        value: 'DENY',
                    },
                    {
                        key: 'X-XSS-Protection',
                        value: '1; mode=block',
                    },
                    {
                        key: 'Referrer-Policy',
                        value: 'strict-origin-when-cross-origin',
                    },
                    {
                        key: 'Permissions-Policy',
                        value:
                            'camera=(), microphone=(), geolocation=(), interest-cohort=()',
                    },
                ],
            },
        ];
    },

    // Redirects
    async redirects() {
        return [
            {
                source: '/home',
                destination: '/dashboard',
                permanent: true,
            },
        ];
    },

    // Rewrites
    async rewrites() {
        return {
            beforeFiles: [
                {
                    source: '/api/:path*',
                    destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/:path*`,
                },
            ],
        };
    },

    // Webpack configuration
    webpack: (config, { isServer, dev }) => {
        // SVG handling
        config.module.rules.push({
            test: /\.svg$/,
            use: ['@svgr/webpack'],
        });

        // Optimize bundle
        if (!dev && !isServer) {
            config.optimization.splitChunks = {
                chunks: 'all',
                cacheGroups: {
                    default: false,
                    vendors: false,
                    framework: {
                        chunks: 'all',
                        name: 'framework',
                        test: /(?<!node_modules.*)[\\/]node_modules[\\/](react|react-dom|scheduler|next)[\\/]/,
                        priority: 40,
                        enforce: true,
                    },
                    lib: {
                        test(module) {
                            return (
                                module.size() > 160000 &&
                                /node_modules[/\\]/.test(module.identifier())
                            );
                        },
                        name(module) {
                            const hash = require('crypto').createHash('sha1');
                            hash.update(module.identifier());
                            return hash.digest('hex').substring(0, 8);
                        },
                        priority: 30,
                        minChunks: 1,
                        reuseExistingChunk: true,
                    },
                    commons: {
                        name: 'commons',
                        minChunks: 2,
                        priority: 20,
                    },
                    shared: {
                        name(module, chunks) {
                            const hash = require('crypto').createHash('sha1');
                            hash.update(chunks.map((c) => c.name).join('_'));
                            return hash.digest('hex').substring(0, 8);
                        },
                        priority: 10,
                        minChunks: 2,
                        reuseExistingChunk: true,
                    },
                },
                maxInitialRequests: 25,
                minSize: 20000,
            };
        }

        return config;
    },

    // Experimental features
    experimental: {
        optimizeCss: true,
        optimizePackageImports: [
            'lucide-react',
            '@phosphor-icons/react',
            'date-fns',
            'recharts',
        ],
        turbo: {
            rules: {
                '*.svg': {
                    loaders: ['@svgr/webpack'],
                    as: '*.js',
                },
            },
        },
        serverActions: {
            bodySizeLimit: '10mb',
        },
    },

    // Type checking
    typescript: {
        ignoreBuildErrors: false,
    },

    // ESLint
    eslint: {
        ignoreDuringBuilds: false,
    },

    // Environment variables
    env: {
        NEXT_PUBLIC_APP_NAME: 'IntelliWaveStockApp',
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
        NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
    },
};

module.exports = withPWA(nextConfig);