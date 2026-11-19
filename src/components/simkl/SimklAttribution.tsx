import { cn } from "@/lib/utils";

/**
 * Attribution required for SIMKL trending / genre data:
 * the section has to name Simkl, and websites have to link back.
 * https://api.simkl.org/api-reference/trending.md
 */
export default function SimklAttribution({
  href,
  className,
}: {
  href: string;
  className?: string;
}) {
  return (
    <p className={cn("text-xs text-white/50", className)}>
      Source:{" "}
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-white/80"
      >
        Simkl
      </a>
    </p>
  );
}
