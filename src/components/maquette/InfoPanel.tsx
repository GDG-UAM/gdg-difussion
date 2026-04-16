"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lightbulb, MousePointerClick, Sigma } from "lucide-react";
import { BlockMath, InlineMath } from "react-katex";
import "katex/dist/katex.min.css";

/**
 * Generic info panel used by both the diffusion-model and U-Net scenes.
 * Lead with intuition (no math), then optional analogy, then the LaTeX
 * formula rendered with KaTeX.
 */
export interface PartInfo {
    id: string;
    title: string;
    intuition: string;
    detail?: string;
    mathLatex: string;
    accent: string;
    label?: string;
}

export function InfoPanel({
    part,
    emptyMessage,
    onClose,
}: {
    part: PartInfo | null;
    emptyMessage?: string;
    onClose?: () => void;
}) {
    return (
        <div className="h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-black/60 backdrop-blur-xl">
            <AnimatePresence mode="wait">
                {part ? (
                    <motion.div
                        key={part.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22 }}
                        className="flex h-full flex-col gap-4 overflow-y-auto scrollbar-thin p-5"
                    >
                        <div>
                            <div
                                className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5"
                                style={{
                                    boxShadow: `0 0 20px ${part.accent}25`,
                                }}
                            >
                                <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                        background: part.accent,
                                        boxShadow: `0 0 8px ${part.accent}`,
                                    }}
                                />
                                <span className="mono text-[9px] uppercase tracking-widest text-white/70">
                                    {part.label || part.id}
                                </span>
                            </div>
                            <h3 className="text-[17px] font-semibold leading-snug text-white">
                                {part.title}
                            </h3>
                        </div>

                        <Section
                            icon={<Lightbulb className="h-3.5 w-3.5" />}
                            title="intuicion"
                            accent={part.accent}
                        >
                            <p className="text-[13px] leading-relaxed text-white/80">
                                {part.intuition}
                            </p>
                        </Section>

                        {part.detail && (
                            <Section
                                icon={
                                    <MousePointerClick className="h-3.5 w-3.5" />
                                }
                                title="analogia"
                            >
                                <p className="text-[12.5px] leading-relaxed text-white/65">
                                    {part.detail}
                                </p>
                            </Section>
                        )}

                        <Section
                            icon={<Sigma className="h-3.5 w-3.5" />}
                            title="formula"
                        >
                            <div className="overflow-x-auto scrollbar-thin rounded-lg border border-white/5 bg-black/60 p-3 text-center text-[13px] text-white/90">
                                <BlockMath math={part.mathLatex} />
                            </div>
                        </Section>

                        {onClose && (
                            <button
                                onClick={onClose}
                                className="mt-auto inline-flex items-center justify-center rounded-md border border-white/10 bg-white/5 py-1.5 text-[11px] text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                            >
                                cerrar
                            </button>
                        )}
                    </motion.div>
                ) : (
                    <motion.div
                        key="idle"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
                    >
                        <div className="grid grid-cols-4 gap-1.5">
                            {["#4285F4", "#EA4335", "#FBBC05", "#34A853"].map(
                                (c) => (
                                    <span
                                        key={c}
                                        className="h-2 w-2 rounded-full"
                                        style={{
                                            background: c,
                                            boxShadow: `0 0 8px ${c}`,
                                        }}
                                    />
                                )
                            )}
                        </div>
                        <div className="text-sm font-medium text-white">
                            Haz click en una pieza
                        </div>
                        <div className="max-w-[240px] text-[11px] leading-relaxed text-white/50">
                            {emptyMessage ??
                                "Cada pieza del plano se explica al pincharla: primero la intuicion, luego la formula."}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function Section({
    icon,
    title,
    children,
    accent,
}: {
    icon: React.ReactNode;
    title: string;
    children: React.ReactNode;
    accent?: string;
}) {
    return (
        <div>
            <div
                className="mb-1.5 inline-flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.18em]"
                style={{ color: accent || "rgba(255,255,255,0.45)" }}
            >
                {icon}
                <span>{title}</span>
            </div>
            {children}
        </div>
    );
}

/** Inline LaTeX helper exposed for use inside general page copy. */
export function InlineLatex({ math }: { math: string }) {
    return <InlineMath math={math} />;
}
