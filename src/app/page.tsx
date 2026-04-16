import Link from "next/link";
import { DiffusionDemo } from "@/components/DiffusionDemo";
import { BrandLockup } from "@/components/BrandLockup";
import { InlineLatex } from "@/components/maquette/InfoPanel";
import { ArrowDown, Boxes, Sparkles } from "lucide-react";

export default function Home() {
    return (
        <div className="relative min-h-screen w-full overflow-hidden noise-bg">
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

            <div
                className="pointer-events-none absolute left-[-10%] top-[10%] h-[420px] w-[420px] rounded-full opacity-[0.15] blur-[120px]"
                style={{ background: "#4285F4" }}
            />
            <div
                className="pointer-events-none absolute right-[-8%] top-[30%] h-[380px] w-[380px] rounded-full opacity-[0.12] blur-[120px]"
                style={{ background: "#EA4335" }}
            />
            <div
                className="pointer-events-none absolute left-[30%] bottom-[-10%] h-[500px] w-[500px] rounded-full opacity-[0.10] blur-[140px]"
                style={{ background: "#34A853" }}
            />

            <div className="relative mx-auto w-full max-w-7xl px-6 py-10 sm:px-8 lg:px-12">
                <Nav />
                <Hero />
                <section id="demo" className="mt-16 scroll-mt-20">
                    <DiffusionDemo />
                </section>
                <Explainer />
                <Footer />
            </div>
        </div>
    );
}

function Nav() {
    return (
        <nav className="flex items-center justify-between">
            <BrandLockup />
            <a
                href="#demo"
                className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/70 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
            >
                <Sparkles className="h-3 w-3" />
                Abrir demo
            </a>
        </nav>
    );
}

function Hero() {
    return (
        <header className="mt-14 flex flex-col items-start gap-6 sm:mt-20">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 backdrop-blur-sm">
                <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inset-0 animate-ping rounded-full bg-[#34A853] opacity-70" />
                    <span className="relative h-1.5 w-1.5 rounded-full bg-[#34A853]" />
                </span>
                <span className="mono text-[10px] uppercase tracking-widest text-white/60">
                    Live DDPM  /  MNIST  /  in-browser
                </span>
            </div>

            <h1 className="max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
                Un modelo de{" "}
                <span className="google-gradient-text">difusion</span>,
                <br />
                generando desde ruido puro.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-white/60 sm:text-lg">
                Nueve trayectorias DDPM corren en paralelo en tu navegador,
                empezando en ruido gaussiano y terminando en digitos. No es una
                animacion: el denoiser calcula la posterior Bayesiana{" "}
                <span className="text-white">
                    <InlineLatex math="p(x_0 \mid x_t)" />
                </span>{" "}
                sobre MNIST en cada paso, exactamente como lo haria una U-Net
                perfectamente entrenada.
            </p>

            <div className="flex flex-wrap items-center gap-3">
                <a
                    href="#demo"
                    className="group inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-all hover:bg-white/90 active:scale-[0.98]"
                >
                    Ver generacion
                    <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
                </a>
                <Link
                    href="/diffusion"
                    className="group relative inline-flex h-11 items-center gap-2 overflow-hidden rounded-full border border-white/15 bg-white/[0.04] px-5 text-sm font-medium text-white backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.08] active:scale-[0.98]"
                >
                    <span
                        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100"
                        style={{
                            background:
                                "linear-gradient(90deg, rgba(66,133,244,0.20), rgba(234,67,53,0.18), rgba(251,188,5,0.18), rgba(52,168,83,0.20))",
                        }}
                    />
                    <Boxes className="relative h-4 w-4" />
                    <span className="relative">Plano 3D del modelo</span>
                </Link>
                <div className="mono flex flex-wrap items-center gap-3 text-[11px] text-white/40">
                    <span>T = 50 pasos</span>
                    <span className="h-3 w-px bg-white/10" />
                    <span>600 muestras MNIST</span>
                    <span className="hidden h-3 w-px bg-white/10 sm:inline-block" />
                    <span className="hidden sm:inline">Cosine beta schedule</span>
                </div>
            </div>
        </header>
    );
}

function Explainer() {
    const steps: Array<{
        n: string;
        color: string;
        title: React.ReactNode;
        body: React.ReactNode;
    }> = [
        {
            n: "01",
            color: "#4285F4",
            title: (
                <>
                    Ruido  <InlineLatex math="x_T" />
                </>
            ),
            body: (
                <>
                    Arrancamos con nueve tensores de ruido gaussiano puro,{" "}
                    <InlineLatex math="\mathcal{N}(0, I)" />. Son los puntos de
                    partida del proceso generativo.
                </>
            ),
        },
        {
            n: "02",
            color: "#EA4335",
            title: "Posterior Bayesiana",
            body: (
                <>
                    En cada paso, estimamos{" "}
                    <InlineLatex math="\hat{x}_0 = \mathbb{E}[x_0 \mid x_t]" />{" "}
                    ponderando cada muestra del dataset por su verosimilitud{" "}
                    <InlineLatex math="q(x_t \mid x_0)" />.
                </>
            ),
        },
        {
            n: "03",
            color: "#FBBC05",
            title: "Paso inverso",
            body: (
                <>
                    Usamos <InlineLatex math="\hat{x}_0" /> para muestrear{" "}
                    <InlineLatex math="x_{t-1}" /> con la posterior DDPM. La
                    estocastica del sampler garantiza diversidad en las
                    generaciones.
                </>
            ),
        },
        {
            n: "04",
            color: "#34A853",
            title: "Digitos reales",
            body: (
                <>
                    Tras <InlineLatex math="T = 50" /> pasos, el ruido inicial
                    ha colapsado a nueve digitos nuevos. Ningun pixel ha sido
                    copiado directamente del dataset.
                </>
            ),
        },
    ];

    return (
        <section className="mt-24">
            <div className="mb-8 flex flex-col gap-2">
                <span className="mono text-[10px] uppercase tracking-widest text-white/40">
                    Que esta pasando
                </span>
                <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    Cuatro pasos, matematicas reales.
                </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((s) => (
                    <div
                        key={s.n}
                        className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] p-5 transition-all hover:border-white/20 hover:bg-white/[0.04]"
                    >
                        <div
                            className="absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 transition-transform duration-500 group-hover:scale-x-100"
                            style={{ background: s.color }}
                        />
                        <div className="flex items-start justify-between">
                            <span
                                className="mono text-xs font-semibold"
                                style={{ color: s.color }}
                            >
                                {s.n}
                            </span>
                            <div
                                className="h-2 w-2 rounded-full"
                                style={{
                                    background: s.color,
                                    boxShadow: `0 0 16px ${s.color}60`,
                                }}
                            />
                        </div>
                        <h3 className="mt-4 text-base font-semibold text-white">
                            {s.title}
                        </h3>
                        <p className="mt-2 text-[13px] leading-relaxed text-white/55">
                            {s.body}
                        </p>
                    </div>
                ))}
            </div>

            <div className="mt-10 rounded-2xl border border-white/10 bg-black/40 p-5 text-[12.5px] leading-relaxed text-white/70">
                <div className="mono mb-2 text-[10px] uppercase tracking-widest text-white/40">
                    Por que es fiel al 100%
                </div>
                Una U-Net entrenada con regresion de{" "}
                <InlineLatex math="\varepsilon" /> aprende a aproximar{" "}
                <span className="text-white">
                    <InlineLatex math="\mathbb{E}[x_0 \mid x_t]" />
                </span>{" "}
                sobre la distribucion de entrenamiento. Aqui calculamos ese
                valor exactamente, de forma cerrada, tomando MNIST como prior
                empirico. El resultado es identico (asymptoticamente) al que
                daria una red perfecta con la misma data. No hay red neuronal
                corriendo, pero la dinamica estocastica, el schedule de ruido,
                la posterior y la formula de muestreo son las del paper{" "}
                <span className="text-white">Ho et al. (2020)</span>.
            </div>
        </section>
    );
}

function Footer() {
    return (
        <footer className="mt-20 flex flex-col items-center gap-3 border-t border-white/10 pt-8 pb-4 text-center">
            <div className="flex items-center gap-2">
                {["#4285F4", "#EA4335", "#FBBC05", "#34A853"].map((c) => (
                    <span
                        key={c}
                        className="h-1.5 w-6 rounded-full"
                        style={{ background: c }}
                    />
                ))}
            </div>
            <p className="mono text-[11px] text-white/40">
                Google Developer Group on Campus  |  Universidad Autonoma de
                Madrid
            </p>
            <a
                href="https://gdguam.es"
                target="_blank"
                rel="noopener noreferrer"
                className="mono text-[11px] text-white/55 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
                gdguam.es
            </a>
        </footer>
    );
}
