"use client";

import * as React from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
    BlueprintLabel,
    DimensionLine,
    FlowRail,
    GridFloor,
    ImageTile,
    LoopArc,
    SceneLights,
    WirePlate,
} from "../maquette/Primitives";
import { CompactUnet } from "./CompactUnet";
import { BetaCurve } from "./BetaCurve";
import { buildXtTextures } from "@/lib/xt-textures";

interface DiffusionModelSceneProps {
    selected: string | null;
    hovered: string | null;
    onSelect: (id: string | null) => void;
    onHover: (id: string | null) => void;
    onOpenUnet: () => void;
}

const TILE_XS = [-8, -4, 0, 4, 8];
const TILE_TS_FWD = ["0", "T/4", "T/2", "3T/4", "T"];
const TILE_TS_REV = ["T", "3T/4", "T/2", "T/4", "0"];

/* central horizontal reference lines (y coordinates) */
const Y_FORWARD = 3.0;
const Y_REVERSE = -0.5;
const Y_UNET = -4.2;

export function DiffusionModelScene(props: DiffusionModelSceneProps) {
    return (
        <Canvas
            camera={{ position: [0, 1.5, 18], fov: 40 }}
            gl={{ antialias: true, alpha: true }}
            onPointerMissed={() => props.onSelect(null)}
            style={{ background: "transparent" }}
        >
            <SceneLights />
            <GridFloor y={-7} />
            <Inner {...props} />
            <OrbitControls
                enablePan={false}
                minDistance={10}
                maxDistance={30}
                maxPolarAngle={Math.PI * 0.85}
                target={[0, -0.5, 0]}
            />
        </Canvas>
    );
}

/* ---------- inner scene (loads textures after mount) ---------- */

function Inner({
    selected,
    hovered,
    onSelect,
    onHover,
    onOpenUnet,
}: DiffusionModelSceneProps) {
    const [fwdTextures, setFwdTextures] = React.useState<THREE.Texture[]>([]);
    const [revTextures, setRevTextures] = React.useState<THREE.Texture[]>([]);

    React.useEffect(() => {
        let disposed = false;
        (async () => {
            try {
                const [fwd, rev] = await Promise.all([
                    buildXtTextures("white", 128, 8),
                    buildXtTextures("blue", 128, 8),
                ]);
                if (disposed) return;
                console.log(
                    "[diffusion-scene] xt textures loaded",
                    fwd.length,
                    rev.length
                );
                setFwdTextures(fwd);
                setRevTextures(rev);
            } catch (err) {
                console.error("[diffusion-scene] texture load failed", err);
            }
        })();
        return () => {
            disposed = true;
        };
    }, []);

    const isSel = (id: string) => selected === id || hovered === id;

    /* ---- clickable group factory ---- */
    const clickable = (id: string) => ({
        onClick: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            onSelect(id);
        },
        onPointerOver: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            onHover(id);
            document.body.style.cursor = "pointer";
        },
        onPointerOut: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            onHover(null);
            document.body.style.cursor = "auto";
        },
    });

    return (
        <>
            {/* ============= FORWARD ROW ============= */}
            <RowContainer
                y={Y_FORWARD}
                label="forward process  /  training"
                sublabel="sin parametros, q(x_t | x_0)"
                accent="#ffd166"
            />
            {TILE_XS.map((x, i) => {
                const isLast = i === TILE_XS.length - 1;
                const isFirst = i === 0;
                const tileId = isFirst
                    ? "x0_forward"
                    : isLast
                      ? "xT_forward"
                      : "xmid_forward";
                return (
                    <group key={`fwd-${i}`} position={[x, Y_FORWARD, 0]} {...clickable(tileId)}>
                        <ImageTile
                            size={[1.9, 1.9]}
                            texture={fwdTextures[i]}
                            accent="#ffd166"
                            highlighted={isSel(tileId)}
                        />
                        <BlueprintLabel
                            accent="#ffd166"
                            offsetY={1.35}
                            sublabel={`t = ${TILE_TS_FWD[i]}`}
                        >
                            x<sub>{TILE_TS_FWD[i]}</sub>
                        </BlueprintLabel>
                    </group>
                );
            })}
            {TILE_XS.slice(0, -1).map((_, i) => (
                <group
                    key={`fwd-arr-${i}`}
                    {...clickable("forward_arrow")}
                >
                    <FlowRail
                        from={[TILE_XS[i] + 1, Y_FORWARD, 0]}
                        to={[TILE_XS[i + 1] - 1, Y_FORWARD, 0]}
                        accent="#ffd166"
                        pulseOffset={i * 0.2}
                        pulse
                    />
                </group>
            ))}

            {/* ============= REVERSE ROW ============= */}
            <RowContainer
                y={Y_REVERSE}
                label="reverse process  /  sampling"
                sublabel="aprendido, p_theta(x_{t-1} | x_t)"
                accent="#7fa8ff"
            />
            {TILE_XS.map((x, i) => {
                const isLast = i === TILE_XS.length - 1;
                const isFirst = i === 0;
                const tileId = isFirst
                    ? "xT_reverse"
                    : isLast
                      ? "x0_reverse"
                      : "xmid_reverse";
                return (
                    <group key={`rev-${i}`} position={[x, Y_REVERSE, 0]} {...clickable(tileId)}>
                        <ImageTile
                            size={[1.9, 1.9]}
                            texture={revTextures[i]}
                            accent="#7fa8ff"
                            highlighted={isSel(tileId)}
                        />
                        <BlueprintLabel
                            accent="#7fa8ff"
                            offsetY={1.35}
                            sublabel={`t = ${TILE_TS_REV[i]}`}
                        >
                            x<sub>{TILE_TS_REV[i]}</sub>
                        </BlueprintLabel>
                    </group>
                );
            })}
            {TILE_XS.slice(0, -1).map((_, i) => (
                <group key={`rev-arr-${i}`} {...clickable("reverse_arrow")}>
                    <FlowRail
                        from={[TILE_XS[i] + 1, Y_REVERSE, 0]}
                        to={[TILE_XS[i + 1] - 1, Y_REVERSE, 0]}
                        accent="#7fa8ff"
                        pulseOffset={i * 0.2}
                        pulse
                    />
                </group>
            ))}

            {/* ============= LOOP ARC over the reverse row ============= */}
            <group {...clickable("loop")}>
                <LoopArc
                    center={[0, Y_REVERSE - 0.15, -1.5]}
                    radiusX={10}
                    radiusY={1.3}
                    accent="#b79dff"
                    startAngle={Math.PI}
                    endAngle={0}
                />
                <group position={[0, Y_REVERSE - 1.55, -1.5]}>
                    <BlueprintLabel accent="#b79dff" sublabel="call eps_theta">
                        T iteraciones
                    </BlueprintLabel>
                </group>
            </group>

            {/* ============= U-Net (compact, clickable) ============= */}
            <CompactUnet
                center={[0, Y_UNET, 0]}
                highlighted={isSel("unet")}
                onSelect={() => {
                    // single click = select, double click opens /unet
                    onSelect("unet");
                }}
                onHover={(h) => onHover(h ? "unet" : null)}
            />

            {/* Call-rails from each reverse tile down to the U-Net */}
            {TILE_XS.map((x, i) => {
                // Skip the last tile (x_0) - the last denoise pushed INTO x_0.
                if (i === TILE_XS.length - 1) return null;
                return (
                    <FlowRail
                        key={`call-${i}`}
                        from={[x + 0.6, Y_REVERSE - 1, 0]}
                        to={[x * 0.3, Y_UNET + 1.3, 0.2]}
                        accent="#b79dff"
                        dashed
                        arrow={false}
                        pulse={false}
                    />
                );
            })}
            {/* UNet "shared" box hint */}
            <group position={[0, Y_UNET + 2.3, 0]}>
                <BlueprintLabel accent="#b79dff" sublabel="la MISMA red, reusada">
                    used T times
                </BlueprintLabel>
            </group>

            {/* Button-like: "Abrir maqueta U-Net" via onDoubleClick */}
            <group
                position={[6, Y_UNET - 1.9, 0]}
                onClick={(e) => {
                    e.stopPropagation();
                    onOpenUnet();
                }}
                onPointerOver={(e) => {
                    e.stopPropagation();
                    document.body.style.cursor = "pointer";
                }}
                onPointerOut={(e) => {
                    e.stopPropagation();
                    document.body.style.cursor = "auto";
                }}
            >
                <WirePlate size={[3.2, 0.55, 0.2]} accent="#b79dff" fillOpacity={0.08} outlineOpacity={0.9} />
                <BlueprintLabel accent="#b79dff">
                    abrir maqueta interna  →
                </BlueprintLabel>
            </group>

            {/* ============= BETA SCHEDULE panel (top back) ============= */}
            <group position={[0, 6.3, -3]} {...clickable("schedule")}>
                <BetaCurve
                    center={[0, 0, 0]}
                    width={10}
                    height={2}
                    onSelect={() => onSelect("schedule")}
                    onHover={(h) => onHover(h ? "schedule" : null)}
                    highlighted={isSel("schedule")}
                />
            </group>

            {/* ============= TIME EMBEDDING (left) ============= */}
            <group position={[-12, 0.5, 0]} {...clickable("time_embed")}>
                <WirePlate
                    size={[1.6, 2, 1.2]}
                    accent="#ffd166"
                    fillOpacity={isSel("time_embed") ? 0.1 : 0.04}
                    outlineOpacity={isSel("time_embed") ? 1 : 0.7}
                    highlighted={isSel("time_embed")}
                />
                <BlueprintLabel accent="#ffd166" offsetY={1.6} sublabel="t -> R^128">
                    t-embed
                </BlueprintLabel>
                {/* 8 little ticks inside to suggest stacked embeddings */}
                {Array.from({ length: 6 }).map((_, i) => (
                    <mesh key={i} position={[0, -0.7 + i * 0.25, 0.61]}>
                        <boxGeometry args={[1.2, 0.06, 0.01]} />
                        <meshBasicMaterial color="#ffd166" transparent opacity={0.65} />
                    </mesh>
                ))}
            </group>
            {/* t-embed dashed fan-out */}
            <FlowRail
                from={[-11.2, 0.5, 0]}
                to={[-3, Y_UNET + 0.5, 0]}
                accent="#ffd166"
                dashed
                pulse={false}
                arrow={false}
            />

            {/* ============= NOISE SOURCE (right) ============= */}
            <group position={[12, Y_REVERSE, 0]} {...clickable("noise")}>
                <WirePlate
                    size={[1.6, 1.6, 1.6]}
                    accent="#7fa8ff"
                    fillOpacity={isSel("noise") ? 0.1 : 0.04}
                    outlineOpacity={isSel("noise") ? 1 : 0.7}
                    highlighted={isSel("noise")}
                />
                <BlueprintLabel accent="#7fa8ff" offsetY={1.3} sublabel="x_T ~ N(0,I)">
                    noise source
                </BlueprintLabel>
                {/* noise dots inside */}
                <NoiseDots count={40} />
            </group>
            {/* noise feed into x_T reverse */}
            <FlowRail
                from={[11.2, Y_REVERSE, 0]}
                to={[TILE_XS[0] + 1, Y_REVERSE, 0]}
                accent="#7fa8ff"
                dashed
                pulse={false}
                arrow={false}
            />

            {/* ============= DIMENSION LINE ============= */}
            <DimensionLine
                from={[TILE_XS[0], Y_FORWARD + 1.7, 0]}
                to={[TILE_XS[TILE_XS.length - 1], Y_FORWARD + 1.7, 0]}
                label="time axis  (0 -> T)"
            />
        </>
    );
}

/* ------------- row container (thin outlined frame around a row) ------------- */

function RowContainer({
    y,
    label,
    sublabel,
    accent,
}: {
    y: number;
    label: string;
    sublabel?: string;
    accent: string;
}) {
    return (
        <group position={[0, y, 0]}>
            <WirePlate
                size={[20, 2.4, 0.02]}
                accent={accent}
                fillOpacity={0.02}
                outlineOpacity={0.28}
            />
            <group position={[-10.6, 1.5, 0]}>
                <BlueprintLabel accent={accent} sublabel={sublabel}>
                    {label}
                </BlueprintLabel>
            </group>
        </group>
    );
}

/* ------------- tiny noise dots inside the noise source ------------- */

function NoiseDots({ count }: { count: number }) {
    const ref = React.useRef<THREE.InstancedMesh>(null);
    const dummy = React.useMemo(() => new THREE.Object3D(), []);

    useFrame((state) => {
        if (!ref.current) return;
        const t = state.clock.elapsedTime;
        for (let i = 0; i < count; i++) {
            const seed = i * 9.13 + 1.7;
            const x = Math.sin(seed + t * 0.7) * 0.55;
            const y = Math.cos(seed * 1.4 + t * 0.9) * 0.55;
            const z = Math.sin(seed * 0.7 + t * 0.5) * 0.55;
            dummy.position.set(x, y, z);
            dummy.updateMatrix();
            ref.current.setMatrixAt(i, dummy.matrix);
        }
        ref.current.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh ref={ref} args={[undefined, undefined, count]}>
            <sphereGeometry args={[0.025, 6, 6]} />
            <meshBasicMaterial color="#9cb8ff" transparent opacity={0.85} />
        </instancedMesh>
    );
}
