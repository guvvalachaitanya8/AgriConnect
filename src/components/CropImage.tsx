import { Sprout } from 'lucide-react';
import { useState } from 'react';

interface CropImageProps {
  src?: string | null;
  alt: string;
  label?: string;
  className?: string;
}

export function CropImage({ src, alt, label, className = '' }: CropImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#E9ECE2] dark:bg-[#192821] text-[#123B2A] dark:text-[#C4D6C8] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="w-8 h-8 opacity-65 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium tracking-wide opacity-80 px-3 text-center">
          {label || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
