import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import { cookies } from 'next/headers';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { AccessibilityProvider } from '@/components/providers/AccessibilityProvider';
import { LocaleProvider } from '@/components/providers/LocaleProvider';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { CursorProvider } from '@/components/motion/CursorProvider';
import { LOCALE_COOKIE, DEFAULT_LOCALE, isLocale } from '@/lib/i18n/config';
import './globals.css';

// Self-hosted fonts — avoids Google Fonts network dependency at build time.
// Files in public/fonts/ downloaded from fonts.gstatic.com (Google Fonts SIL OFL / Apache 2).
const fontBody = localFont({
  src: '../public/fonts/inter.woff2',
  variable: '--font-body',
  weight: '100 900',
  display: 'swap',
});

const fontDisplay = localFont({
  src: '../public/fonts/syne.woff2',
  variable: '--font-display',
  weight: '400 800',
  display: 'swap',
});

const fontMono = localFont({
  src: '../public/fonts/jetbrains-mono.woff2',
  variable: '--font-mono',
  weight: '100 800',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'ProBotica - AI Automation, Bots & Prompt Engineering',
    template: '%s · ProBotica',
  },
  description: 'AI assistants, prompt packs and automation systems for real business workflows. Built for teams that need output, not demos.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://probotica.at'),
};

export const viewport: Viewport = {
  themeColor: '#070907',
  width: 'device-width',
  initialScale: 1,
};

const INIT_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('probotica-theme')||'system';var m=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var r=t==='system'?m:t;d.dataset.theme=(r==='light'?'light':'dark');var a=localStorage.getItem('probotica-accessibility');var p=a?JSON.parse(a):{};d.dataset.contrast=p.contrast||'default';d.dataset.motion=p.motion||'default';d.dataset.transparency=p.transparency||'default';d.dataset.reading=p.reading||'default';d.dataset.colorMode=p.colorMode||'default';}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;

  return (
    <html
      lang={locale}
      className={`${fontBody.variable} ${fontDisplay.variable} ${fontMono.variable}`}
      data-theme="dark"
      data-contrast="default"
      data-motion="default"
      data-transparency="default"
      data-reading="default"
      data-color-mode="default"
      suppressHydrationWarning
    >
      <body className="bg-premium">
        <Script id="probotica-init-theme" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: INIT_SCRIPT }} />
        <LocaleProvider locale={locale}>
          <AuthProvider>
            <ThemeProvider>
              <AccessibilityProvider>
                <CursorProvider />
                {children}
              </AccessibilityProvider>
            </ThemeProvider>
          </AuthProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
