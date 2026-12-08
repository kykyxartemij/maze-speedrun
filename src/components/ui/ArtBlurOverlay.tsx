import type { ReactNode } from 'react';
import { type ArtColor, ART_COLOR_CLASS } from './art.types';
import { cn } from './art.utils';

type Props = {
  color?: ArtColor;
  className?: string;
  children: ReactNode;
};

export default function ArtBlurOverlay({ color, className, children }: Props) {
  return (
    <div className={cn('art-blur-overlay', color && ART_COLOR_CLASS[color], className)}>
      {children}
    </div>
  );
}
