import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from './providers';
import { cn } from '@/lib/utils';
import '@/styles/globals.css';

// Fonts
const fontSans = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

// Metadata
export const metadata: Metadata = {
  title: {
    default: 'IntelliWaveStockApp - Enterprise SaaS ERP + AI Platform',
    template: '%s | IntelliWaveStockApp',
  },
  description:
    'Next-generation AI-powered SaaS ERP platform for inventory, POS, CRM, accounting, HRM, and e-commerce.',
  keywords: [
    'ERP',
    'SaaS',
    'Inventory Management',
    'POS',
    'Accounting',
    'CRM',
    'HRM',
    'AI Business Intelligence',
  ],
  authors: [{ name: 'IntelliWave Technologies' }],
  creator: 'IntelliWave Technologies',
  publisher: 'IntelliWave Technologies',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://intelliwave.app',
    siteName: 'IntelliWaveStockApp',
    title: 'IntelliWaveStockApp - Enterprise SaaS ERP + AI Platform',
    description:
      'Next-generation AI-powered SaaS ERP platform for businesses worldwide.',
    images: [
      {
        url: 'https://intelliwave.app/og-image.png',
        width: 1200,
        height: 630,
        alt: 'IntelliWaveStockApp',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IntelliWaveStockApp',
    description:
      'Next-generation AI-powered SaaS ERP platform for businesses worldwide.',
    images: ['https://intelliwave.app/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  manifest: '/manifest.json',
};

// Viewport
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(fontSans.variable, fontMono.variable)}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  const theme = localStorage.getItem('intelliwave-ui');
                  if (theme) {
                    const parsed = JSON.parse(theme);
                    const themeValue = parsed.state?.theme;
                    if (themeValue === 'dark' || (themeValue === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                      document.documentElement.classList.add('dark');
                    }
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}