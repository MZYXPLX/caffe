import type { Metadata } from 'next';
import { Atkinson_Hyperlegible_Next, Lora } from 'next/font/google';

import './globals.css';

const lora = Lora({ variable: '--font-lora', subsets: ['latin'], weight: ['500'] });
const atkinson = Atkinson_Hyperlegible_Next({
  variable: '--font-atkinson',
  subsets: ['latin'],
  weight: ['400', '600'],
  // Next has no fallback metrics for this font yet; without this it warns on every request.
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Commotion admin',
  description: 'For the Commotion team: brands, cafés and café staff.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-GB" className={`${lora.variable} ${atkinson.variable}`}>
      <body>{children}</body>
    </html>
  );
}
