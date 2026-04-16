import Image from "next/image";

interface BrandLockupProps {
    title?: string;
    subtitle?: string;
    /** When true, render only the mark (no text) — used in mobile or compact slots. */
    compact?: boolean;
    /** External link. Defaults to the chapter's homepage. */
    href?: string;
}

/**
 * Shared header lockup: the GDG on Campus mark + a short text label.
 * Renders as an external link to the chapter's website; target="_blank" so
 * the user can jump out without losing the demo session.
 */
export function BrandLockup({
    title = "GDG on Campus",
    subtitle = "UAM",
    compact = false,
    href = "https://gdguam.es",
}: BrandLockupProps) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-2.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-white/[0.04]"
            title={`${title} ${subtitle} — ${href.replace(/^https?:\/\//, "")}`}
        >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] p-1 ring-1 ring-white/10 transition-colors group-hover:ring-white/20">
                <Image
                    src="/gdg-logo.png"
                    alt="GDG on Campus UAM"
                    width={28}
                    height={28}
                    className="h-7 w-7 object-contain"
                    priority
                />
            </div>
            {!compact && (
                <div className="leading-tight">
                    <div className="text-sm font-semibold text-white">
                        {title}
                    </div>
                    <div className="mono text-[10px] uppercase tracking-widest text-white/50 transition-colors group-hover:text-white/70">
                        {subtitle}  ·  gdguam.es
                    </div>
                </div>
            )}
        </a>
    );
}
