"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Grid, Html, Line } from "@react-three/drei";

/**
 * Blueprint-style 3D primitives.
 *
 * The entire diffusion-model maquette is meant to read as an engineering
 * drawing extruded into 3D: mostly line work (wireframes) over very subtle
 * transparent fills, precise grid floor, labelled with schematic annotations.
 * Nothing plastic, nothing metallic - just structure and flow.
 */

/* ------------------------------------------------------------------ */
/* WirePlate - outlined box with a translucent fill. Used as the      */
/* visual "footprint" for every station in the scene.                  */
/* ------------------------------------------------------------------ */
export function WirePlate({
    size,
    accent,
    fillOpacity = 0.05,
    outlineOpacity = 0.65,
    highlighted = false,
}: {
    size: [number, number, number];
    accent: string;
    fillOpacity?: number;
    outlineOpacity?: number;
    highlighted?: boolean;
}) {
    const [w, h, d] = size;
    const corners = React.useMemo<[number, number, number][][]>(() => {
        const hx = w / 2,
            hy = h / 2,
            hz = d / 2;
        const v = (x: number, y: number, z: number): [number, number, number] =>
            [x, y, z];
        // 12 edges of the box, drawn as separate line segments.
        const edges: [number, number, number][][] = [
            [v(-hx, -hy, -hz), v(hx, -hy, -hz)],
            [v(-hx, -hy, hz), v(hx, -hy, hz)],
            [v(-hx, hy, -hz), v(hx, hy, -hz)],
            [v(-hx, hy, hz), v(hx, hy, hz)],
            [v(-hx, -hy, -hz), v(-hx, hy, -hz)],
            [v(-hx, -hy, hz), v(-hx, hy, hz)],
            [v(hx, -hy, -hz), v(hx, hy, -hz)],
            [v(hx, -hy, hz), v(hx, hy, hz)],
            [v(-hx, -hy, -hz), v(-hx, -hy, hz)],
            [v(hx, -hy, -hz), v(hx, -hy, hz)],
            [v(-hx, hy, -hz), v(-hx, hy, hz)],
            [v(hx, hy, -hz), v(hx, hy, hz)],
        ];
        return edges;
    }, [w, h, d]);

    return (
        <group>
            {/* translucent fill - reads as a "soft glass" volume */}
            <mesh>
                <boxGeometry args={size} />
                <meshBasicMaterial
                    color={accent}
                    transparent
                    opacity={fillOpacity}
                    depthWrite={false}
                />
            </mesh>
            {/* edges */}
            {corners.map((pts, i) => (
                <Line
                    key={i}
                    points={pts}
                    color={accent}
                    lineWidth={highlighted ? 2 : 1}
                    transparent
                    opacity={outlineOpacity}
                />
            ))}
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* ImageTile - a thin plate displaying the x_t image. Thin enough to  */
/* feel like a blueprint element, with a bright outlined frame.        */
/* ------------------------------------------------------------------ */
export function ImageTile({
    size,
    texture,
    accent,
    highlighted = false,
}: {
    size: [number, number]; // width, height
    texture?: THREE.Texture | null;
    accent: string;
    highlighted?: boolean;
}) {
    const [w, h] = size;
    const outline = React.useMemo<[number, number, number][]>(() => {
        const hx = w / 2,
            hy = h / 2;
        return [
            [-hx, -hy, 0],
            [hx, -hy, 0],
            [hx, hy, 0],
            [-hx, hy, 0],
            [-hx, -hy, 0],
        ];
    }, [w, h]);

    return (
        <group>
            {/* image plane (or dark fallback) */}
            {texture ? (
                <mesh key="withtex" position={[0, 0, 0]}>
                    <planeGeometry args={[w, h]} />
                    <meshBasicMaterial
                        map={texture}
                        color="#ffffff"
                        toneMapped={false}
                    />
                </mesh>
            ) : (
                <mesh key="notex" position={[0, 0, 0]}>
                    <planeGeometry args={[w, h]} />
                    <meshBasicMaterial
                        color="#0b0e18"
                        toneMapped={false}
                    />
                </mesh>
            )}

            {/* bright outline frame */}
            <Line
                points={outline}
                color={accent}
                lineWidth={highlighted ? 2 : 1.1}
                transparent
                opacity={highlighted ? 1 : 0.75}
            />

            {/* tick marks at the corners, classic blueprint detail */}
            {[
                [-w / 2, -h / 2],
                [w / 2, -h / 2],
                [w / 2, h / 2],
                [-w / 2, h / 2],
            ].map(([x, y], i) => {
                const sx = x < 0 ? 1 : -1;
                const sy = y < 0 ? 1 : -1;
                return (
                    <Line
                        key={i}
                        points={[
                            [x, y, 0.02],
                            [x + sx * 0.18, y, 0.02],
                            [x + sx * 0.18, y + sy * 0.18, 0.02],
                        ]}
                        color={accent}
                        lineWidth={1.8}
                        transparent
                        opacity={0.9}
                    />
                );
            })}
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* FlowRail - straight line with moving chevrons to indicate direction */
/* of data flow. Solid = data flow. Dashed is separate component.      */
/* ------------------------------------------------------------------ */
export function FlowRail({
    from,
    to,
    accent,
    dashed = false,
    arrow = true,
    pulseOffset = 0,
    pulse = true,
}: {
    from: [number, number, number];
    to: [number, number, number];
    accent: string;
    dashed?: boolean;
    arrow?: boolean;
    pulseOffset?: number;
    pulse?: boolean;
}) {
    const start = React.useMemo(() => new THREE.Vector3(...from), [from]);
    const end = React.useMemo(() => new THREE.Vector3(...to), [to]);

    const line = React.useMemo<[number, number, number][]>(
        () => [from, to],
        [from, to]
    );

    // Head (chevron) at the "to" end, 3D V-shape
    const head = React.useMemo(() => {
        const dir = end.clone().sub(start).normalize();
        const tangent = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
        if (tangent.lengthSq() < 0.01)
            tangent.set(0, -dir.z, dir.y).normalize();
        const tip = end.clone().sub(dir.clone().multiplyScalar(0.05));
        const back = tip.clone().sub(dir.clone().multiplyScalar(0.3));
        const left = back.clone().add(tangent.clone().multiplyScalar(0.18));
        const right = back.clone().sub(tangent.clone().multiplyScalar(0.18));
        return { tip, left, right };
    }, [start, end]);

    // pulse chevron that travels the rail
    const chevRef = React.useRef<THREE.Group>(null);
    useFrame((state) => {
        if (!chevRef.current) return;
        if (!pulse) {
            chevRef.current.visible = false;
            return;
        }
        const t = ((state.clock.elapsedTime * 0.6 + pulseOffset) % 1);
        chevRef.current.visible = true;
        const pos = start.clone().lerp(end, t);
        chevRef.current.position.copy(pos);
    });

    return (
        <group>
            <Line
                points={line}
                color={accent}
                lineWidth={1.3}
                dashed={dashed}
                dashSize={0.2}
                gapSize={0.14}
                transparent
                opacity={0.75}
            />
            {arrow && (
                <>
                    <Line
                        points={[head.tip.toArray(), head.left.toArray()]}
                        color={accent}
                        lineWidth={1.6}
                        transparent
                        opacity={0.9}
                    />
                    <Line
                        points={[head.tip.toArray(), head.right.toArray()]}
                        color={accent}
                        lineWidth={1.6}
                        transparent
                        opacity={0.9}
                    />
                </>
            )}
            <group ref={chevRef}>
                <mesh>
                    <sphereGeometry args={[0.08, 12, 12]} />
                    <meshBasicMaterial color={accent} toneMapped={false} />
                </mesh>
            </group>
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* LoopArc - a semicircular arrow making the 'repeat T times' visible. */
/* ------------------------------------------------------------------ */
export function LoopArc({
    center,
    radiusX,
    radiusY,
    accent,
    startAngle = Math.PI,
    endAngle = 0,
    segments = 48,
}: {
    center: [number, number, number];
    radiusX: number;
    radiusY: number;
    accent: string;
    startAngle?: number;
    endAngle?: number;
    segments?: number;
}) {
    const pts = React.useMemo<[number, number, number][]>(() => {
        const out: [number, number, number][] = [];
        for (let i = 0; i <= segments; i++) {
            const a =
                startAngle + (endAngle - startAngle) * (i / segments);
            out.push([
                center[0] + Math.cos(a) * radiusX,
                center[1] + Math.sin(a) * radiusY,
                center[2],
            ]);
        }
        return out;
    }, [center, radiusX, radiusY, startAngle, endAngle, segments]);

    // animate a marker running along the arc
    const markerRef = React.useRef<THREE.Mesh>(null);
    useFrame((state) => {
        if (!markerRef.current) return;
        const tt = (state.clock.elapsedTime * 0.25) % 1;
        const a = startAngle + (endAngle - startAngle) * tt;
        markerRef.current.position.set(
            center[0] + Math.cos(a) * radiusX,
            center[1] + Math.sin(a) * radiusY,
            center[2]
        );
    });

    // arrow head at endAngle
    const head = React.useMemo(() => {
        const a = endAngle;
        const tip: [number, number, number] = [
            center[0] + Math.cos(a) * radiusX,
            center[1] + Math.sin(a) * radiusY,
            center[2],
        ];
        // tangent direction
        const tangent = new THREE.Vector3(
            -Math.sin(a) * radiusX,
            Math.cos(a) * radiusY,
            0
        ).normalize();
        const sign = endAngle < startAngle ? -1 : 1;
        const dir = tangent.clone().multiplyScalar(sign);
        const back = new THREE.Vector3(...tip).sub(
            dir.clone().multiplyScalar(0.35)
        );
        const normal = new THREE.Vector3(dir.y, -dir.x, 0).normalize();
        const left = back.clone().add(normal.clone().multiplyScalar(0.18));
        const right = back.clone().sub(normal.clone().multiplyScalar(0.18));
        return { tip, left: left.toArray() as [number, number, number], right: right.toArray() as [number, number, number] };
    }, [center, radiusX, radiusY, startAngle, endAngle]);

    return (
        <group>
            <Line
                points={pts}
                color={accent}
                lineWidth={1.4}
                dashed
                dashSize={0.22}
                gapSize={0.16}
                transparent
                opacity={0.75}
            />
            <Line
                points={[head.tip, head.left]}
                color={accent}
                lineWidth={1.8}
                transparent
                opacity={0.9}
            />
            <Line
                points={[head.tip, head.right]}
                color={accent}
                lineWidth={1.8}
                transparent
                opacity={0.9}
            />
            <mesh ref={markerRef}>
                <sphereGeometry args={[0.07, 12, 12]} />
                <meshBasicMaterial color={accent} toneMapped={false} />
            </mesh>
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* BlueprintLabel - floating technical label with a leader line back   */
/* to the element it annotates.                                        */
/* ------------------------------------------------------------------ */
export function BlueprintLabel({
    children,
    sublabel,
    accent,
    offsetY = 0,
    offsetX = 0,
}: {
    children: React.ReactNode;
    sublabel?: React.ReactNode;
    accent: string;
    offsetY?: number;
    offsetX?: number;
}) {
    return (
        <Html
            position={[offsetX, offsetY, 0]}
            center
            distanceFactor={9}
            occlude={false}
            style={{ pointerEvents: "none" }}
        >
            <div className="flex flex-col items-center gap-[2px] whitespace-nowrap">
                <span
                    className="mono rounded-sm border px-2 py-0.5 text-[10px] font-medium tracking-wide text-white/95"
                    style={{
                        borderColor: `${accent}50`,
                        background: "rgba(6,8,16,0.7)",
                        boxShadow: `0 0 14px ${accent}18`,
                    }}
                >
                    {children}
                </span>
                {sublabel ? (
                    <span className="mono rounded-sm bg-black/50 px-1.5 py-0.5 text-[8px] text-white/45">
                        {sublabel}
                    </span>
                ) : null}
            </div>
        </Html>
    );
}

/* ------------------------------------------------------------------ */
/* DimensionLine - classic drafting measure-line with end ticks.       */
/* ------------------------------------------------------------------ */
export function DimensionLine({
    from,
    to,
    label,
    accent = "#7a85a0",
}: {
    from: [number, number, number];
    to: [number, number, number];
    label: string;
    accent?: string;
}) {
    const startV = new THREE.Vector3(...from);
    const endV = new THREE.Vector3(...to);
    const dir = endV.clone().sub(startV).normalize();
    const normal = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
    const tickL = 0.22;
    const s1 = startV.clone().add(normal.clone().multiplyScalar(tickL / 2));
    const s2 = startV.clone().sub(normal.clone().multiplyScalar(tickL / 2));
    const e1 = endV.clone().add(normal.clone().multiplyScalar(tickL / 2));
    const e2 = endV.clone().sub(normal.clone().multiplyScalar(tickL / 2));
    const mid = startV.clone().lerp(endV, 0.5);

    return (
        <group>
            <Line
                points={[from, to]}
                color={accent}
                lineWidth={1}
                transparent
                opacity={0.6}
            />
            <Line
                points={[s1.toArray(), s2.toArray()] as [number, number, number][]}
                color={accent}
                lineWidth={1}
                transparent
                opacity={0.6}
            />
            <Line
                points={[e1.toArray(), e2.toArray()] as [number, number, number][]}
                color={accent}
                lineWidth={1}
                transparent
                opacity={0.6}
            />
            <Html
                position={mid.toArray()}
                center
                distanceFactor={10}
                style={{ pointerEvents: "none" }}
            >
                <span className="mono rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-white/70">
                    {label}
                </span>
            </Html>
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* GridFloor - technical graph-paper grid, faintly lit.                 */
/* ------------------------------------------------------------------ */
export function GridFloor({ y = -6 }: { y?: number }) {
    return (
        <Grid
            position={[0, y, 0]}
            args={[40, 40]}
            cellSize={0.5}
            cellThickness={0.5}
            cellColor="#222a38"
            sectionSize={2}
            sectionThickness={1}
            sectionColor="#3c4a66"
            fadeDistance={28}
            fadeStrength={1}
            followCamera={false}
            infiniteGrid
        />
    );
}

/* ------------------------------------------------------------------ */
/* SceneLights - blueprint scenes need almost no realistic lighting;   */
/* ambient + a single soft rim keeps materials legible.                */
/* ------------------------------------------------------------------ */
export function SceneLights() {
    return (
        <>
            <ambientLight intensity={0.7} />
            <hemisphereLight args={["#c8d4ff", "#0a0a0d", 0.35]} />
            <directionalLight
                position={[5, 8, 5]}
                intensity={0.35}
                color="#ffffff"
            />
        </>
    );
}
