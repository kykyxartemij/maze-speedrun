import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { GAME_TITLE } from '@/lib/constants';
import './globals.css';
import '@/components/ui/art.style.css';

export const metadata: Metadata = {
  title: GAME_TITLE,
  description: 'Find the exit as fast as you can.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
