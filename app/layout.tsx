import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, DM_Sans, IBM_Plex_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-bricolage',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-mono',
});

export const metadata: Metadata = {
  title: 'VC-010 · Five Artists Engine',
  description:
    'Offline-first song creation engine specialized for BackRoad Voltage, Vail Cipher, Funkastatic, DJ Faultline, and Aisle Nine.',
  openGraph: {
    title: 'VC-010 · Five Artists Engine',
    description:
      'Offline-first song creation engine specialized for BackRoad Voltage, Vail Cipher, Funkastatic, DJ Faultline, and Aisle Nine.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e0d12',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${dmSans.variable} ${ibmMono.variable}`}
    >
      <body className="min-h-[100dvh] bg-canvas text-ink antialiased overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
