import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * The source "input selector" on the playback deck.
 *
 * Live deployments ship 23 sources; as an inline row of chips that was a wall
 * that pushed the player down and buried the choice. Here the deck shows only
 * what is playing — the full list is one press away, keyboard-navigable, and
 * marked so colour is never the only signal.
 */
interface SourcePickerProps {
  sources: Array<{ key: string; name: string }>;
  selectedSource: string;
  onSourceChange: (sourceKey: string) => void;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export default function SourcePicker({
  sources,
  selectedSource,
  onSourceChange,
  className,
  open,
  onOpenChange,
}: SourcePickerProps) {
  const current = sources.find(source => source.key === selectedSource);
  const currentName = current?.name ?? sources[0]?.name ?? "No source";

  // Controlled when the page needs to open it from the failure panel, plain
  // local state otherwise.
  const [localOpen, setLocalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : localOpen;
  const setOpen = (next: boolean) => {
    onOpenChange?.(next);
    if (!isControlled) setLocalOpen(next);
  };

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "group flex min-h-12 items-center gap-3 px-4 text-left transition-colors duration-150 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60",
            className
          )}
          aria-label={`Source: ${currentName}. ${sources.length} available`}
        >
          <span className="min-w-0">
            <span className="text-stage-muted block font-mono text-[0.625rem] uppercase tracking-[0.16em]">
              Source
            </span>
            <span className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-stage-body truncate font-medium text-white">
                {currentName}
              </span>
              <span className="text-stage-dim font-mono text-[0.6875rem] tabular-nums">
                {sources.length}
              </span>
            </span>
          </span>
          <ChevronDown
            className="text-stage-muted h-4 w-4 shrink-0 transition-transform duration-150 group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="bg-stage-1 ring-stage-hairline w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-md p-0 ring-1"
      >
        <div className="border-stage-hairline flex items-baseline justify-between border-b px-3 py-2">
          <p className="text-stage-muted font-mono text-[0.625rem] uppercase tracking-[0.16em]">
            Sources
          </p>
          <p className="text-stage-dim font-mono text-[0.6875rem] tabular-nums">
            {sources.length} available
          </p>
        </div>
        <ul
          className="max-h-[min(20rem,55vh)] overflow-y-auto p-1"
          aria-label="Video sources"
        >
          {sources.map(source => {
            const isCurrent = source.key === current?.key;
            return (
              <li key={source.key}>
                <button
                  type="button"
                  onClick={() => {
                    onSourceChange(source.key);
                    setOpen(false);
                  }}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-3 rounded-sm px-2.5 text-left text-[0.8125rem] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                    isCurrent
                      ? "text-white"
                      : "text-stage-dim hover:bg-white/5 hover:text-white"
                  )}
                >
                  <span className="truncate font-medium">{source.name}</span>
                  {isCurrent && (
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-[0.625rem] uppercase tracking-[0.12em] text-accent">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Playing
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
