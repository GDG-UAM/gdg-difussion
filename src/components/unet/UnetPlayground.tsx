"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
    ArrowLeft,
    Orbit,
    Pause,
    Play,
    RotateCcw,
    Waypoints,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/BrandLockup";
import { InfoPanel, type PartInfo } from "@/components/maquette/InfoPanel";
import { UNET_BLOCKS_BY_ID, UNET_OPS_BY_ID } from "@/lib/unet-data";

const UnetScene = dynamic(
    () => import("./UnetScene").then((m) => m.UnetScene),
    { ssr: false }
);

const FLOW_DURATION_MS = 4200;

export function UnetPlayground() {
    const [selected, setSelected] = React.useState<string | null>(null);
    const [hovered, setHovered] = React.useState<string | null>(null);
    const [autoRotate, setAutoRotate] = React.useState(false);
    const [flowing, setFlowing] = React.useState(false);
    const [dataFlow, setDataFlow] = React.useState(-1);

    React.useEffect(() => {
        if (!flowing) {
            setDataFlow(-1);
            return;
        }
        const start = performance.now();
        let raf = 0;
        const tick = (now: number) => {
            const p = Math.min(1, (now - start) / FLOW_DURATION_MS);
            setDataFlow(p);
            if (p >= 1) {
                setFlowing(false);
                setDataFlow(1);
                setTimeout(() => setDataFlow(-1), 800);
                return;
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [flowing]);

    const activeId = selected ?? hovered;
    const activeOp = activeId ? UNET_OPS_BY_ID.get(activeId) : null;
    const activeBlock = activeOp ? UNET_BLOCKS_BY_ID.get(activeOp.groupId) : null;
    const active: PartInfo | null = activeOp
        ? {
              id: activeOp.id,
              title: activeOp.title,
              intuition: activeOp.intuition,
              detail: activeOp.detail,
              mathLatex: activeOp.mathLatex,
              accent: activeOp.accent,
              label: `${activeBlock?.label ?? ""}  ·  ${activeOp.label}`,
          }
        : null;

    return (
        <div className="relative h-screen w-full overflow-hidden bg-[#05070c]">
            {/* subtle gradients */}
            <div
                className="pointer-events-none absolute inset-0 opacity-75"
                style={{
                    background:
                        "radial-gradient(ellipse at 15% 10%, rgba(127,168,255,0.10), transparent 55%), radial-gradient(ellipse at 85% 95%, rgba(255,107,107,0.08), transparent 55%), radial-gradient(ellipse at 50% 100%, rgba(183,157,255,0.10), transparent 50%)",
                }}
            />

            {/* top bar */}
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-5">
                <Link
                    href="/diffusion"
                    className="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"
                >
                    <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                    Volver al plano del modelo
                </Link>
                <BrandLockup
                    title="U-Net  ·  plano 3D"
                    subtitle="GDG UAM"
                />
            </div>

            {/* headline */}
            <div className="pointer-events-none absolute left-6 top-20 z-10 max-w-md">
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    className="pointer-events-auto"
                >
                    <div className="mono mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-widest text-white/60 backdrop-blur-md">
                        <span className="relative flex h-1.5 w-1.5">
                            <span className="absolute inset-0 animate-ping rounded-full bg-[#7fa8ff] opacity-70" />
                            <span className="relative h-1.5 w-1.5 rounded-full bg-[#7fa8ff]" />
                        </span>
                        dentro del denoiser
                    </div>
                    <h1 className="text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">
                        La{" "}
                        <span className="google-gradient-text">U-Net</span>,
                        bloque a bloque.
                    </h1>
                    <p className="mt-2 text-[13px] leading-relaxed text-white/60">
                        Esta red comprime la imagen (encoder), la mezcla
                        globalmente con self-attention (bottleneck) y la
                        reconstruye (decoder). Las lineas amarillas dashed son
                        skip connections. Click en un bloque para la
                        intuicion y la formula real.
                    </p>
                </motion.div>
            </div>

            {/* 3D scene */}
            <div className="absolute inset-0 z-0">
                <UnetScene
                    selected={selected}
                    hovered={hovered}
                    onSelect={setSelected}
                    onHover={setHovered}
                    dataFlow={dataFlow}
                    autoRotate={autoRotate}
                />
            </div>

            {/* right sidebar */}
            <div className="pointer-events-none absolute right-5 top-24 bottom-24 z-10 hidden w-[360px] lg:block">
                <div className="pointer-events-auto h-full">
                    <InfoPanel
                        part={active}
                        emptyMessage="Pincha cualquier bloque, skip connection o el time embedding para ver la intuicion y la formula."
                    />
                </div>
            </div>

            {/* bottom controls */}
            <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 p-5">
                <Legend />
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="primary"
                        onClick={() => setFlowing((f) => !f)}
                    >
                        {flowing ? (
                            <>
                                <Pause className="h-4 w-4" /> Parar flujo
                            </>
                        ) : (
                            <>
                                <Play className="h-4 w-4 translate-x-[1px]" />
                                Animar forward
                            </>
                        )}
                    </Button>
                    <Button
                        variant="secondary"
                        onClick={() => setAutoRotate((a) => !a)}
                    >
                        <Orbit className="h-4 w-4" />
                        {autoRotate ? "Parar rotacion" : "Auto rotar"}
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() => {
                            setSelected(null);
                            setHovered(null);
                            setFlowing(false);
                            setAutoRotate(false);
                        }}
                    >
                        <RotateCcw className="h-4 w-4" /> Reset
                    </Button>
                    <div className="mono ml-auto hidden items-center gap-2 text-[11px] text-white/40 sm:flex">
                        <Waypoints className="h-3.5 w-3.5" />
                        drag para rotar  ·  scroll para zoom
                    </div>
                </div>

                <AnimatePresence>
                    {active && (
                        <motion.div
                            key={active.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 20 }}
                            className="lg:hidden"
                        >
                            <InfoPanel part={active} />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}

function Legend() {
    const items = [
        { color: "#7fa8ff", label: "encoder" },
        { color: "#b79dff", label: "bottleneck" },
        { color: "#ff6b6b", label: "decoder" },
        { color: "#ffd166", label: "skip / time" },
    ];
    return (
        <div className="inline-flex flex-wrap items-center gap-3 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur-md">
            {items.map((i) => (
                <div
                    key={i.label}
                    className="flex items-center gap-1.5 text-[10px] text-white/60"
                >
                    <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                            background: i.color,
                            boxShadow: `0 0 8px ${i.color}`,
                        }}
                    />
                    <span className="mono">{i.label}</span>
                </div>
            ))}
        </div>
    );
}
