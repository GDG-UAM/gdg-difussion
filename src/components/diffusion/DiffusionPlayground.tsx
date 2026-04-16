"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ArrowLeft, Boxes, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/BrandLockup";
import { InfoPanel, type PartInfo } from "../maquette/InfoPanel";
import { DIFFUSION_PARTS } from "@/lib/diffusion-model-data";

const DiffusionModelScene = dynamic(
    () =>
        import("./DiffusionModelScene").then((m) => m.DiffusionModelScene),
    { ssr: false }
);

export function DiffusionPlayground() {
    const router = useRouter();
    const [selected, setSelected] = React.useState<string | null>(null);
    const [hovered, setHovered] = React.useState<string | null>(null);

    const activeId = selected ?? hovered;
    const active: PartInfo | null = activeId
        ? (DIFFUSION_PARTS[activeId] ?? null)
        : null;

    return (
        <div className="relative h-screen w-full overflow-hidden bg-[#05070c]">
            {/* subtle global tints */}
            <div
                className="pointer-events-none absolute inset-0 opacity-75"
                style={{
                    background:
                        "radial-gradient(ellipse at 10% 5%, rgba(66,133,244,0.12), transparent 55%), radial-gradient(ellipse at 90% 100%, rgba(234,67,53,0.08), transparent 55%)",
                }}
            />

            {/* top bar */}
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-5">
                <Link
                    href="/"
                    className="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"
                >
                    <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                    Volver al demo
                </Link>
                <BrandLockup
                    title="Diffusion Model  ·  plano 3D"
                    subtitle="GDG UAM"
                />
            </div>

            {/* title / subtitle */}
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
                        plano 3D del proceso
                    </div>
                    <h1 className="text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">
                        El modelo de{" "}
                        <span className="google-gradient-text">
                            difusion
                        </span>
                        , pieza por pieza.
                    </h1>
                    <p className="mt-2 text-[13px] leading-relaxed text-white/60">
                        Arriba el <span className="text-white">forward</span>{" "}
                        (anadir ruido, sin aprender). Abajo el{" "}
                        <span className="text-white">reverse</span> (quitarlo,
                        T veces, con la U-Net). Click en cualquier pieza para
                        ver la intuicion y la formula.
                    </p>
                </motion.div>
            </div>

            {/* 3D scene */}
            <div className="absolute inset-0 z-0">
                <DiffusionModelScene
                    selected={selected}
                    hovered={hovered}
                    onSelect={setSelected}
                    onHover={setHovered}
                    onOpenUnet={() => router.push("/unet")}
                />
            </div>

            {/* right sidebar: info panel */}
            <div className="pointer-events-none absolute right-5 top-24 bottom-24 z-10 hidden w-[360px] lg:block">
                <div className="pointer-events-auto h-full">
                    <InfoPanel
                        part={active}
                        emptyMessage="Pincha un tile x_t, una flecha, la U-Net o el schedule para ver la explicacion."
                    />
                </div>
            </div>

            {/* bottom controls */}
            <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 p-5">
                <Legend />
                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/unet">
                        <Button variant="primary">
                            <Boxes className="h-4 w-4" /> Abrir maqueta U-Net
                        </Button>
                    </Link>
                    <Button
                        variant="ghost"
                        onClick={() => {
                            setSelected(null);
                            setHovered(null);
                        }}
                    >
                        <RotateCcw className="h-4 w-4" /> Reset
                    </Button>
                    <div className="mono ml-auto hidden text-[11px] text-white/40 sm:block">
                        drag para rotar  ·  scroll para zoom
                    </div>
                </div>
            </div>
        </div>
    );
}

function Legend() {
    const items = [
        { color: "#ffd166", label: "forward  +ruido" },
        { color: "#7fa8ff", label: "reverse  -ruido" },
        { color: "#b79dff", label: "U-Net / loop" },
        { color: "#ff6b6b", label: "beta schedule" },
        { color: "#6be09b", label: "alpha bar" },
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
