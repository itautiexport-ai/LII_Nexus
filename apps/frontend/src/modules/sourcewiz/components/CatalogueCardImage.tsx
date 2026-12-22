import { ImgHTMLAttributes, useEffect, useRef, useState } from "react";

// Do not assign a remote image URL until its card is near the viewport.
export function CatalogueCardImage({ src, fallbackSrc, onError, priority = false, style, ...props }: ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean; fallbackSrc?: string }) {
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(priority);
  useEffect(() => {
    if (ready || priority) return;
    if (typeof IntersectionObserver === "undefined") { setReady(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setReady(true); observer.disconnect(); }
    }, { rootMargin: "200px" });
    if (image.current) observer.observe(image.current);
    return () => observer.disconnect();
  }, [ready, priority]);
  return <img {...props} ref={image} src={ready || priority ? src : undefined} width={480} height={360}
    loading={priority ? "eager" : "lazy"} decoding="async" aria-busy={!ready && !priority}
    onError={event => {
      if (fallbackSrc && event.currentTarget.getAttribute("src") !== fallbackSrc) event.currentTarget.src = fallbackSrc;
      else onError?.(event);
    }}
    style={{ width: "100%", height: "100%", objectFit: "contain", ...style }} />;
}
