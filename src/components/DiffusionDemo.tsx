"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BlockMath } from "react-katex";
import "katex/dist/katex.min.css";
import { Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Card } from "@/components/ui/card";
import { InlineLatex } from "@/components/maquette/InfoPanel";
import { loadMnistSubset, type MnistDataset } from "@/lib/mnist";
import { makeCosineSchedule, type Schedule } from "@/lib/ddpm";
import {
    NonParametricSampler,
    type SampleState,
} from "@/lib/nonparametric_ddpm";

const T_STEPS = 50;
const GRID = 9; // parallel generations (3x3)
const CELL_SIZE = 28;
const GOOGLE_COLORS = ["#4285F4", "#EA4335", "#FBBC05", "#34A853"];

type Status = "loading" | "ready" | "running" | "paused" | "done";

/**
 * Full demo orchestration:
 *  - Load MNIST subset from /mnist-subset.bin
 *  - Build a cosine schedule (T=50)
 *  - Instantiate one NonParametricSampler (dataset is shared, so we reuse)
 *  - Run GRID parallel reverse trajectories, each with its own initial noise
 *  - Animate all cells in lockstep so the grid evolves noise -> digits together
 */
export function DiffusionDemo() {
    /* ---------- persistent refs ---------- */
    const scheduleRef = React.useRef<Schedule | null>(null);
    const samplerRef = React.useRef<NonParametricSampler | null>(null);
    const datasetRef = React.useRef<MnistDataset | null>(null);

    // Per-cell mutable state. xt lives here so we don't re-render on every tick.
    const cellsRef = React.useRef<
        { xt: Float32Array; snapshot: SampleState | null }[]
    >([]);

    /* ---------- UI state ---------- */
    const [status, setStatus] = React.useState<Status>("loading");
    const [step, setStep] = React.useState(0);
    const [speed, setSpeed] = React.useState(1);
    const [hoveredCell, setHoveredCell] = React.useState<number | null>(null);

    // A counter bumped each sampler tick, used as the render signal for
    // per-cell canvases & the param panel without flooding React with tensors.
    const [tick, setTick] = React.useState(0);

    const statusRef = React.useRef<Status>("loading");
    const speedRef = React.useRef(1);
    const stepRef = React.useRef(0);
    const rafRef = React.useRef<number | null>(null);
    const lastFrameMsRef = React.useRef(0);

    React.useEffect(() => {
        statusRef.current = status;
    }, [status]);
    React.useEffect(() => {
        speedRef.current = speed;
    }, [speed]);

    /* ---------- refs to the canvases we blit into ---------- */
    const mainCanvasRefs = React.useRef<(HTMLCanvasElement | null)[]>([]);
    const x0CanvasRefs = React.useRef<(HTMLCanvasElement | null)[]>([]);
    const scratchImg = React.useRef<ImageData | null>(null);

    /* ---------- one-time init: load MNIST + build sampler ---------- */
    React.useEffect(() => {
        let cancelled = false;
        (async () => {
            const dataset = await loadMnistSubset();
            if (cancelled) return;
            datasetRef.current = dataset;
            const schedule = makeCosineSchedule(T_STEPS);
            scheduleRef.current = schedule;
            samplerRef.current = new NonParametricSampler({
                schedule,
                dataset: dataset.data,
                N: dataset.N,
                dim: dataset.dim,
                topK: 3,
                stochastic: true,
            });

            // Seed all GRID cells with fresh initial noise.
            const cells = [];
            for (let i = 0; i < GRID; i++) {
                cells.push({
                    xt: samplerRef.current.initialNoise(),
                    snapshot: null as SampleState | null,
                });
            }
            cellsRef.current = cells;

            scratchImg.current = new ImageData(CELL_SIZE, CELL_SIZE);

            // Render initial noise.
            renderAll();
            setStatus("ready");
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ---------- blit helpers ---------- */
    const blitTensorTo = React.useCallback(
        (tensor: Float32Array, canvas: HTMLCanvasElement | null) => {
            if (!canvas) return;
            const img = scratchImg.current!;
            const d = img.data;
            // MNIST-ish: tensor is in [-1, 1], 0 = black, high = bright stroke.
            // We tint the bright pixels with a subtle blue->white gradient for
            // a Google-ish look without losing legibility.
            for (let i = 0; i < CELL_SIZE * CELL_SIZE; i++) {
                let v = (tensor[i] + 1) * 127.5;
                if (v < 0) v = 0;
                else if (v > 255) v = 255;
                const g = v | 0;
                // mild blue-tint on highlights
                const r = Math.min(255, (g * 230) / 255);
                const gg = Math.min(255, (g * 240) / 255);
                const b = Math.min(255, g + ((255 - g) * 0) / 255);
                d[i * 4] = r;
                d[i * 4 + 1] = gg;
                d[i * 4 + 2] = b;
                d[i * 4 + 3] = 255;
            }
            const ctx = canvas.getContext("2d");
            ctx?.putImageData(img, 0, 0);
        },
        []
    );

    const blitDatasetSample = React.useCallback(
        (sampleIdx: number, canvas: HTMLCanvasElement | null) => {
            const ds = datasetRef.current;
            if (!ds || !canvas) return;
            const slice = ds.data.subarray(
                sampleIdx * ds.dim,
                (sampleIdx + 1) * ds.dim
            );
            blitTensorTo(slice, canvas);
        },
        [blitTensorTo]
    );

    const renderAll = React.useCallback(() => {
        const cells = cellsRef.current;
        for (let i = 0; i < cells.length; i++) {
            const c = cells[i];
            const canvas = mainCanvasRefs.current[i];
            if (!canvas) continue;
            canvas.width = CELL_SIZE;
            canvas.height = CELL_SIZE;
            blitTensorTo(c.xt, canvas);

            const xc = x0CanvasRefs.current[i];
            if (xc) {
                xc.width = CELL_SIZE;
                xc.height = CELL_SIZE;
                blitTensorTo(c.snapshot?.xHat0 ?? c.xt, xc);
            }
        }
    }, [blitTensorTo]);

    /* ---------- animation driver ---------- */
    const doStep = React.useCallback(() => {
        const sampler = samplerRef.current;
        const schedule = scheduleRef.current;
        if (!sampler || !schedule) return false;
        const cells = cellsRef.current;

        const currentT = T_STEPS - 1 - stepRef.current;
        if (currentT < 0) return false;

        for (let i = 0; i < cells.length; i++) {
            const c = cells[i];
            const est = sampler.estimateX0(c.xt, currentT);
            c.snapshot = {
                xt: c.xt,
                xHat0: est.xHat0,
                topIndices: est.topIndices,
                topWeights: est.topWeights,
                t: currentT,
            };
            c.xt = sampler.reverseStep(c.xt, est.xHat0, currentT);
        }

        renderAll();
        return true;
    }, [renderAll]);

    const loop = React.useCallback(
        (now: number) => {
            if (statusRef.current !== "running") {
                rafRef.current = null;
                return;
            }
            if (lastFrameMsRef.current === 0) {
                lastFrameMsRef.current = now;
                rafRef.current = requestAnimationFrame(loop);
                return;
            }
            const stepMs = 180 / speedRef.current;
            const dt = now - lastFrameMsRef.current;
            if (dt >= stepMs) {
                lastFrameMsRef.current = now;
                const ok = doStep();
                if (!ok) {
                    setStatus("done");
                    rafRef.current = null;
                    return;
                }
                const next = stepRef.current + 1;
                stepRef.current = next;
                setStep(next);
                setTick((n) => n + 1);
                if (next >= T_STEPS) {
                    setStatus("done");
                    rafRef.current = null;
                    return;
                }
            }
            rafRef.current = requestAnimationFrame(loop);
        },
        [doStep]
    );

    React.useEffect(() => {
        if (status === "running" && rafRef.current === null) {
            rafRef.current = requestAnimationFrame(loop);
        }
        return () => {
            if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, [status, loop]);

    const start = React.useCallback(() => {
        const sampler = samplerRef.current;
        if (!sampler) return;
        // If we're at the end, reseed automatically.
        if (statusRef.current === "done" || stepRef.current >= T_STEPS) {
            const cells = cellsRef.current;
            for (const c of cells) {
                c.xt = sampler.initialNoise();
                c.snapshot = null;
            }
            stepRef.current = 0;
            setStep(0);
            setTick((n) => n + 1);
            renderAll();
        }
        lastFrameMsRef.current = 0;
        setStatus("running");
    }, [renderAll]);

    const pause = React.useCallback(() => setStatus("paused"), []);

    const reseed = React.useCallback(() => {
        const sampler = samplerRef.current;
        if (!sampler) return;
        const cells = cellsRef.current;
        for (const c of cells) {
            c.xt = sampler.initialNoise();
            c.snapshot = null;
        }
        stepRef.current = 0;
        setStep(0);
        setTick((n) => n + 1);
        renderAll();
        lastFrameMsRef.current = 0;
        setStatus("running");
    }, [renderAll]);

    /* ---------- derived ---------- */
    const schedule = scheduleRef.current;
    const currentT = schedule
        ? Math.max(0, T_STEPS - 1 - Math.min(step, T_STEPS - 1))
        : 0;
    const beta = schedule ? schedule.beta[currentT] : 0;
    const alphaBar = schedule ? schedule.alphaBar[currentT] : 1;
    const progress = step / T_STEPS;

    // When the user hovers a cell, surface its top neighbors.
    const hoverCell =
        hoveredCell !== null ? cellsRef.current[hoveredCell] : null;
    const topNeighbors =
        hoverCell?.snapshot && datasetRef.current
            ? Array.from(hoverCell.snapshot.topIndices).map((idx, k) => ({
                  idx,
                  weight: hoverCell.snapshot!.topWeights[k],
                  label: datasetRef.current!.labels[idx],
              }))
            : null;

    return (
        <div className="grid w-full gap-6 lg:grid-cols-[1fr_340px]">
            {/* ---- left column: grid of generations ---- */}
            <Card className="relative overflow-hidden p-6">
                <div
                    className="pointer-events-none absolute inset-0 opacity-60"
                    style={{
                        background:
                            "radial-gradient(ellipse at 15% 0%, rgba(66,133,244,0.14), transparent 55%), radial-gradient(ellipse at 85% 100%, rgba(52,168,83,0.12), transparent 55%)",
                    }}
                />
                <div className="relative">
                    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-semibold tracking-tight text-white">
                                Generaciones en paralelo
                            </h3>
                            <p className="mt-1 text-xs text-white/50">
                                Nueve trayectorias DDPM arrancando desde
                                distintos ruidos iniciales.
                            </p>
                        </div>
                        <StepPill step={step} total={T_STEPS} status={status} />
                    </div>

                    <GenerationGrid
                        cells={cellsRef.current}
                        mainCanvasRefs={mainCanvasRefs}
                        onHoverCell={setHoveredCell}
                        tick={tick}
                        status={status}
                        step={step}
                    />

                    {/* Controls */}
                    <div className="mt-6 flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <Button
                                variant="primary"
                                size="icon"
                                disabled={status === "loading"}
                                onClick={() =>
                                    status === "running" ? pause() : start()
                                }
                                aria-label={
                                    status === "running" ? "Pause" : "Play"
                                }
                            >
                                {status === "running" ? (
                                    <Pause className="h-4 w-4" />
                                ) : (
                                    <Play className="h-4 w-4 translate-x-[1px]" />
                                )}
                            </Button>
                            <Button
                                variant="secondary"
                                size="icon"
                                disabled={status === "loading"}
                                onClick={reseed}
                                aria-label="Regenerar"
                            >
                                <RotateCcw className="h-4 w-4" />
                            </Button>
                            <button
                                disabled={status === "loading"}
                                onClick={reseed}
                                className="group flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-white/80 transition-all hover:border-white/25 hover:bg-white/10"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                Nuevas muestras
                            </button>
                            <div className="ml-auto flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5">
                                {[0.5, 1, 2].map((s) => (
                                    <button
                                        key={s}
                                        onClick={() => setSpeed(s)}
                                        className={
                                            "mono rounded-md px-2.5 py-1 text-[11px] transition-colors " +
                                            (speed === s
                                                ? "bg-white/10 text-white"
                                                : "text-white/50 hover:text-white")
                                        }
                                    >
                                        {s}x
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-white/50">
                                <span className="mono">t = {T_STEPS - 1}</span>
                                <span className="mono">
                                    progreso {(progress * 100) | 0}%
                                </span>
                                <span className="mono">t = 0</span>
                            </div>
                            <Slider
                                value={[step]}
                                min={0}
                                max={T_STEPS}
                                step={1}
                                disabled
                            />
                        </div>
                    </div>
                </div>
            </Card>

            {/* ---- right column: per-cell inspector + math ---- */}
            <div className="space-y-4">
                <Card className="p-5">
                    <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold tracking-tight text-white">
                            El modelo por dentro
                        </h3>
                        <span className="text-[10px] uppercase tracking-wider text-white/40">
                            hover cell
                        </span>
                    </div>

                    <AnimatePresence mode="wait">
                        {hoveredCell !== null && topNeighbors ? (
                            <motion.div
                                key={`hover-${hoveredCell}`}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.18 }}
                                className="space-y-4"
                            >
                                <div>
                                    <div className="mb-2 text-[11px] text-white/50">
                                        x_hat_0 (lo que el modelo piensa que es
                                        x_0)
                                    </div>
                                    <div className="mx-auto aspect-square w-full max-w-[200px] overflow-hidden rounded-xl border border-white/10 bg-black">
                                        <canvas
                                            ref={(el) => {
                                                x0CanvasRefs.current[
                                                    hoveredCell
                                                ] = el;
                                                if (el) {
                                                    el.width = CELL_SIZE;
                                                    el.height = CELL_SIZE;
                                                    const c =
                                                        cellsRef.current[
                                                            hoveredCell
                                                        ];
                                                    if (c) {
                                                        blitTensorTo(
                                                            c.snapshot?.xHat0 ??
                                                                c.xt,
                                                            el
                                                        );
                                                    }
                                                }
                                            }}
                                            className="h-full w-full"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <div className="mb-2 text-[11px] text-white/50">
                                        vecinos mas influyentes del dataset
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {topNeighbors.map((n, k) => (
                                            <NeighborTile
                                                key={`${tick}-${n.idx}`}
                                                index={n.idx}
                                                weight={n.weight}
                                                label={n.label}
                                                onCanvas={(el) =>
                                                    blitDatasetSample(
                                                        n.idx,
                                                        el
                                                    )
                                                }
                                            />
                                        ))}
                                    </div>
                                </div>
                            </motion.div>
                        ) : (
                            <motion.div
                                key="idle"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-center text-[11px] leading-relaxed text-white/50"
                            >
                                Pasa el raton por encima de una celda para ver
                                la estimacion del denoiser y los vecinos del
                                dataset que mas pesan en la prediccion.
                            </motion.div>
                        )}
                    </AnimatePresence>
                </Card>

                <MathPanel
                    t={currentT}
                    T={T_STEPS}
                    beta={beta}
                    alphaBar={alphaBar}
                    status={status}
                />
            </div>
        </div>
    );
}

/* -------------------- sub components -------------------- */

function GenerationGrid({
    cells,
    mainCanvasRefs,
    onHoverCell,
    tick,
    status,
    step,
}: {
    cells: { xt: Float32Array; snapshot: unknown }[];
    mainCanvasRefs: React.RefObject<(HTMLCanvasElement | null)[]>;
    onHoverCell: (i: number | null) => void;
    tick: number;
    status: Status;
    step: number;
}) {
    return (
        <div className="relative grid grid-cols-3 gap-3 sm:gap-4">
            {Array.from({ length: GRID }).map((_, i) => {
                const accent = GOOGLE_COLORS[i % GOOGLE_COLORS.length];
                return (
                    <motion.div
                        key={i}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-black"
                        onMouseEnter={() => onHoverCell(i)}
                        onMouseLeave={() => onHoverCell(null)}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{
                            delay: i * 0.03,
                            duration: 0.35,
                            ease: "easeOut",
                        }}
                        whileHover={{ scale: 1.03 }}
                    >
                        {/* per-cell halo */}
                        <div
                            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                            style={{
                                background: `radial-gradient(circle at center, ${accent}20, transparent 70%)`,
                                boxShadow: `inset 0 0 40px ${accent}20`,
                            }}
                        />
                        <canvas
                            ref={(el) => {
                                mainCanvasRefs.current[i] = el;
                            }}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            className="block h-full w-full"
                            style={{ imageRendering: "pixelated" }}
                        />
                        {/* tiny corner indicator */}
                        <div
                            className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full"
                            style={{
                                background: accent,
                                boxShadow:
                                    status === "running"
                                        ? `0 0 8px ${accent}cc`
                                        : "none",
                            }}
                        />
                        {/* progress stripe */}
                        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/5">
                            <motion.div
                                className="h-full"
                                style={{ background: accent }}
                                animate={{
                                    width: `${(step / T_STEPS) * 100}%`,
                                }}
                                transition={{ duration: 0.2, ease: "linear" }}
                            />
                        </div>
                        {/* silent consumer to make TS/ESLint happy */}
                        <span className="hidden">
                            {tick}
                            {cells.length}
                        </span>
                    </motion.div>
                );
            })}
        </div>
    );
}

function NeighborTile({
    index,
    weight,
    label,
    onCanvas,
}: {
    index: number;
    weight: number;
    label: number;
    onCanvas: (el: HTMLCanvasElement | null) => void;
}) {
    return (
        <motion.div
            layout
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2 }}
            className="relative overflow-hidden rounded-lg border border-white/10 bg-black/60 p-1.5"
        >
            <div className="aspect-square w-full overflow-hidden rounded">
                <canvas
                    ref={onCanvas}
                    width={CELL_SIZE}
                    height={CELL_SIZE}
                    className="h-full w-full"
                    style={{ imageRendering: "pixelated" }}
                />
            </div>
            <div className="mt-1 flex items-center justify-between">
                <span className="mono rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-white/60">
                    #{label}
                </span>
                <span className="mono text-[9px] text-white/40">
                    {(weight * 100).toFixed(1)}%
                </span>
            </div>
            {/* hidden to keep index in JSX for key invariants */}
            <span className="hidden">{index}</span>
        </motion.div>
    );
}

function StepPill({
    step,
    total,
    status,
}: {
    step: number;
    total: number;
    status: Status;
}) {
    const active = status === "running";
    return (
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1">
            <span className="relative flex h-2 w-2">
                {active && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-[#34A853] opacity-70" />
                )}
                <span
                    className="relative h-2 w-2 rounded-full"
                    style={{ background: active ? "#34A853" : "#888" }}
                />
            </span>
            <span className="mono text-[11px] text-white/80">
                {status === "loading"
                    ? "cargando dataset..."
                    : status === "done"
                      ? `completado / ${total} pasos`
                      : `paso ${String(step).padStart(2, "0")} / ${total}`}
            </span>
        </div>
    );
}

function MathPanel({
    t,
    T,
    beta,
    alphaBar,
    status,
}: {
    t: number;
    T: number;
    beta: number;
    alphaBar: number;
    status: Status;
}) {
    return (
        <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold tracking-tight text-white">
                    Parametros
                </h3>
                <span className="mono text-[10px] uppercase tracking-wider text-white/40">
                    cosine, T={T}
                </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
                <StatBox
                    label={<InlineLatex math="t" />}
                    value={t}
                    digits={0}
                    hint="paso actual"
                    accent="#4285F4"
                />
                <StatBox
                    label={<InlineLatex math="\beta_t" />}
                    value={beta}
                    digits={5}
                    hint="varianza"
                    accent="#EA4335"
                />
                <StatBox
                    label={<InlineLatex math="\bar\alpha_t" />}
                    value={alphaBar}
                    digits={4}
                    hint="senal"
                    accent="#34A853"
                />
            </div>

            <div className="mt-4 space-y-1 rounded-lg border border-white/5 bg-black/40 p-3 text-[11px] text-white/80">
                <div className="mono mb-1 text-[9px] uppercase tracking-widest text-white/40">
                    sampler no-parametrico
                </div>
                <BlockMath math={"\\hat{x}_0 = \\sum_i w_i\\, x_0^{(i)}"} />
                <BlockMath
                    math={
                        "w_i \\propto \\exp\\!\\left(-\\frac{\\|x_t - \\sqrt{\\bar\\alpha_t}\\, x_0^{(i)}\\|^2}{2(1-\\bar\\alpha_t)}\\right)"
                    }
                />
                <BlockMath
                    math={
                        "x_{t-1} \\sim q(x_{t-1} \\mid x_t, \\hat{x}_0)"
                    }
                />
            </div>
            <div className="mt-3 text-[10px] leading-relaxed text-white/45">
                {status === "done"
                    ? "Los 9 digitos han sido generados desde ruido puro, sin conocimiento previo del resultado."
                    : status === "running"
                      ? "El denoiser calcula la posterior Bayesiana sobre el dataset en cada paso."
                      : "Pulsa play para iniciar la difusion inversa."}
            </div>
        </Card>
    );
}

function StatBox({
    label,
    value,
    digits,
    hint,
    accent,
}: {
    label: React.ReactNode;
    value: number;
    digits: number;
    hint: string;
    accent: string;
}) {
    return (
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
            <div
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{ background: accent }}
            />
            <div className="text-[11px] text-white/60">
                {label}
            </div>
            <AnimatePresence mode="popLayout">
                <motion.div
                    key={value.toFixed(digits)}
                    initial={{ y: 5, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -5, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="mono mt-0.5 text-base font-semibold text-white"
                >
                    {value.toFixed(digits)}
                </motion.div>
            </AnimatePresence>
            <div className="mt-0.5 text-[9px] text-white/40">{hint}</div>
        </div>
    );
}
