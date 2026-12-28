export type SkeletonVariant = "page" | "cards" | "table" | "form";
export function LoadingSkeleton({variant="page",label="Loading data…"}:{variant?:SkeletonVariant;label?:string}) {
 return <section className={`nexus-skeleton nexus-skeleton--${variant}`} role="status" aria-live="polite" aria-busy="true">
  <span className="nexus-sr-only">{label}</span>
  <div aria-hidden="true">
   <div className="nexus-skeleton-bar nexus-skeleton-title" />
   {variant === "cards" ? <div className="nexus-skeleton-grid">{Array.from({length:8},(_,i)=><div className="nexus-skeleton-card" key={i}><div className="nexus-skeleton-bar nexus-skeleton-image"/><div className="nexus-skeleton-bar"/><div className="nexus-skeleton-bar nexus-skeleton-short"/></div>)}</div> : variant === "form" ? <div className="nexus-skeleton-form">{Array.from({length:6},(_,i)=><div key={i}><div className="nexus-skeleton-bar nexus-skeleton-short"/><div className="nexus-skeleton-bar nexus-skeleton-input"/></div>)}</div> : <div className="nexus-skeleton-table">{Array.from({length:variant === "table"?8:6},(_,i)=><div className="nexus-skeleton-row" key={i}><div className="nexus-skeleton-bar"/><div className="nexus-skeleton-bar"/><div className="nexus-skeleton-bar"/></div>)}</div>}
  </div>
 </section>;
}
export function LoadingSpinner({label="Loading more products…"}:{label?:string}) {
 return <div className="nexus-loading-spinner" role="status" aria-live="polite"><span className="nexus-spinner-ring" aria-hidden="true"/>{label}</div>;
}
export function skeletonForPath(path:string):SkeletonVariant {
 if (/\/sourcewiz\/(products|list-products|create-catalogue)$/.test(path)) return "cards";
 if (/(\/add|\/new|\/edit|\/form)(\/|$)/.test(path)) return "form";
 if (/users|permissions|list|records|history|report/.test(path)) return "table";
 return "page";
}

// Shimmer is opt-in only on the gallery's product and catalogue screens.
export function isGalleryLoadingPath(path:string):boolean {
 return /^\/admin\/(?:sourcewiz\/)?(?:products|manage-products|create-catalogue|catalogue-history)\/?$/.test(path)
  || /^\/admin\/sourcewiz\/edit-catalogue\/[^/]+\/?$/.test(path);
}
