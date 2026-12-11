import React, { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { DISH_VISUAL_STYLE_GUIDE, resolveDishAssetUrl } from '../config/dishAssets';

interface DishThumbnailProps {
  src: string;
  alt: string;
  sizeClass?: string;
}

export const DishThumbnail: React.FC<DishThumbnailProps> = ({
  src,
  alt,
  sizeClass = 'h-20 w-20',
}) => {
  const [hasError, setHasError] = useState(false);
  const resolvedSrc = resolveDishAssetUrl(src);

  useEffect(() => {
    setHasError(false);
  }, [resolvedSrc]);

  return (
    <div
      className={`${sizeClass} ${DISH_VISUAL_STYLE_GUIDE.containerClass} flex shrink-0 items-center justify-center overflow-hidden p-1.5`}
    >
      {resolvedSrc && !hasError ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          onError={() => setHasError(true)}
          className="h-full w-full rounded-xl object-contain"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-xl bg-orange-50 text-orange-600">
          <Utensils className="h-7 w-7 stroke-[1.75]" />
        </div>
      )}
    </div>
  );
};
