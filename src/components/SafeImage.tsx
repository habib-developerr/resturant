import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { isSafeHttpUrl } from '../lib/format.ts';

type SafeImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
  width?: number;
  height?: number;
};

function toWebpCandidate(url: string): string | null {
  if (!url.startsWith('/src/assets/images/')) return null;
  if (/\.jpe?g$/i.test(url)) {
    return url.replace(/\.jpe?g$/i, '.webp');
  }
  return null;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  priority = false,
  width,
  height,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && isSafeHttpUrl(src) ? src : '';

  if (!validSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE6] text-[#6E6A61] px-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className="w-5 h-5 mb-1.5 opacity-50" strokeWidth={1.5} />
        <span className="text-xs tracking-wide">{fallbackLabel || alt}</span>
      </div>
    );
  }

  const webpSrc = toWebpCandidate(validSrc);

  const imgProps = {
    src: validSrc,
    alt,
    width,
    height,
    referrerPolicy: 'no-referrer' as const,
    loading: priority ? ('eager' as const) : ('lazy' as const),
    decoding: priority ? ('sync' as const) : ('async' as const),
    fetchPriority: priority ? ('high' as const) : ('auto' as const),
    onError: () => setFailed(true),
    className,
  };

  if (webpSrc) {
    return (
      <picture className="block w-full h-full">
        <source srcSet={webpSrc} type="image/webp" />
        <img {...imgProps} />
      </picture>
    );
  }

  return <img {...imgProps} />;
}
