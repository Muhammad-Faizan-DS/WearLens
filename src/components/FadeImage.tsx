import { ImgHTMLAttributes, useCallback, useState } from 'react';

// An <img> that fades in once it has loaded instead of popping in line by line. Put it in a
// container with the `shimmer` class (see index.css) for a soft loading placeholder.
export function FadeImage({ className = '', onLoad, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [loaded, setLoaded] = useState(false);
  // Images already in the browser cache may finish before React attaches onLoad.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <img
      ref={ref}
      {...props}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      // Keeps any hover zoom working: the image animates both opacity and transform.
      className={`${className.replace(/\btransition-(transform|opacity)\b/g, '')} transition-[opacity,transform] duration-500 ${
        loaded ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
