import { useState } from 'react';
import { getInitials } from '../lib/formatters.js';

const SIZE_CLASSES = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-20 h-20 text-xl',
  xl: 'w-32 h-32 sm:w-40 sm:h-40 text-3xl',
};

export default function PlayerAvatar({
  name,
  photoUrl,
  size = 'md',
  className = '',
  accentColor = null,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(photoUrl && !imgFailed);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900 flex items-center justify-center font-display font-bold text-slate-200 select-none ${sizeClass} ${className}`}
      style={
        accentColor
          ? { borderColor: accentColor, boxShadow: `0 0 24px -6px ${accentColor}55` }
          : undefined
      }
      aria-label={name ? `${name} photo` : 'Player photo'}
    >
      {showImage ? (
        <img
          src={photoUrl}
          alt={name || 'Player'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="tracking-wide text-slate-300">{getInitials(name)}</span>
      )}
    </div>
  );
}
