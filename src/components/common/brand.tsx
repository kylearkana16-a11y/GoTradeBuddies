import { cn } from "@/lib/utils";

/** The official icon of the theme with the GoTradeBuddies letters. The images are set in v16.css; collapsed, the sidebar keeps the icon only. */
export const Brand = ({ className }: { className?: string }) => (
  <div className={cn("axis-sidebar-brand", className)}>
    <span className="axis-brand-symbol" aria-hidden="true" />
    <span className="brand-wordmark" role="img" aria-label="GoTradeBuddies" />
  </div>
);
