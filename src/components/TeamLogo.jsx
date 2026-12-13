import { useState } from 'react';

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px] rounded-md',
  sm: 'h-8 w-8 text-xs rounded-lg',
  md: 'h-11 w-11 text-xs rounded-xl',
  lg: 'h-16 w-16 text-sm rounded-2xl',
};

export default function TeamLogo({ team, size = 'sm', className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const logoUrl = team?.logoUrl;
  const showImage = Boolean(logoUrl && !imgFailed);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const color = team?.color || '#10b981';

  return (
    <div
      className={`shrink-0 overflow-hidden flex items-center justify-center font-display font-extrabold select-none ${sizeClass} ${className}`}
      style={
        showImage
          ? { border: `1.5px solid ${color}`, backgroundColor: '#0f172a' }
          : { backgroundColor: color, color: '#020617' }
      }
      aria-label={team?.name ? `${team.name} logo` : 'Team logo'}
    >
      {showImage ? (
        <img
          src={logoUrl}
          alt={team?.name || 'Team logo'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="px-1 truncate">{team?.shortName || 'TEAM'}</span>
      )}
    </div>
  );
}
