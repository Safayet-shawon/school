import Image from 'next/image';
import type { Institution } from '@/api/types';

interface EmblemProps {
  emblem: Institution['emblem'];
  /** Rendered height. Width follows the emblem's own proportions. */
  height: number;
  alt?: string;
  priority?: boolean;
  className?: string;
}

export function Emblem({ emblem, height, alt = '', priority, className }: EmblemProps) {
  const width = Math.round((emblem.width / emblem.height) * height);
  return (
    <Image
      src={emblem.src}
      alt={alt}
      width={width}
      height={height}
      preload={priority}
      unoptimized={emblem.src.endsWith('.svg')}
      className={className}
    />
  );
}
