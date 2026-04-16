"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import {
    TIME_FANOUT,
    UNET_BLOCKS,
    UNET_FLOW,
    UNET_SKIPS,
    type UnetBlock,
} from "@/lib/unet-data";
import { FlowRail } from "@/components/maquette/Primitives";

const blockMap = new Map(UNET_BLOCKS.map((b) => [b.id, b] as const));

const MAIN_FLOW = "#7fa8ff";
const DECODER_FLOW = "#ff6b6b";
const SKIP = "#ffd166";
const TIME = "#ffd166";

/**
 * Blueprint-style edges between U-Net blocks:
 *   - main data flow     : solid thin rails with directional chevrons
 *   - skip connections   : dashed arcs with a subtle pulse
 *   - time embedding     : dotted leader lines fanning out to every block
 *
 * Everything is drawn with `Line` primitives (no plastic tubes).
 */
export function Connections({ dataFlow }: { dataFlow: number }) {
    return (
        <group>
            {/* main flow (encoder -> bottleneck -> decoder) */}
            {UNET_FLOW.map(([fromId, toId], i) => {
                const from = blockMap.get(fromId)!;
                const to = blockMap.get(toId)!;
                // Colour-grade by position: blue on the encoder half, red on the decoder half.
                const midpoint = UNET_FLOW.length / 2;
                const color = i < midpoint ? MAIN_FLOW : DECODER_FLOW;
                return (
                    <FlowRail
                        key={`flow-${i}`}
                        from={from.position}
                        to={to.position}
                        accent={color}
                        pulse={dataFlow >= 0}
                        pulseOffset={i * 0.12}
                    />
                );
            })}

            {/* skip connections: dashed arcs overhead */}
            {UNET_SKIPS.map(([fromId, toId], i) => {
                const from = blockMap.get(fromId)!;
                const to = blockMap.get(toId)!;
                return (
                    <SkipArc
                        key={`skip-${i}`}
                        from={from}
                        to={to}
                        index={i}
                    />
                );
            })}

            {/* time embedding fan-out: dotted leaders */}
            {TIME_FANOUT.map((toId) => {
                const from = blockMap.get("time")!;
                const to = blockMap.get(toId)!;
                return (
                    <Line
                        key={`time-${toId}`}
                        points={[from.position, to.position]}
                        color={TIME}
                        lineWidth={1}
                        dashed
                        dashSize={0.15}
                        gapSize={0.12}
                        transparent
                        opacity={0.35}
                    />
                );
            })}
        </group>
    );
}

/* -------------------- skip arc -------------------- */

function SkipArc({
    from,
    to,
    index,
}: {
    from: UnetBlock;
    to: UnetBlock;
    index: number;
}) {
    const pts = React.useMemo(() => {
        const start = new THREE.Vector3(...from.position);
        const end = new THREE.Vector3(...to.position);
        const mid = start.clone().lerp(end, 0.5);
        // Arc upward over the U so the skip clearly crosses the gap.
        mid.y += 1.4 + Math.abs(start.x) * 0.05;
        mid.z += 0.6;
        const curve = new THREE.CatmullRomCurve3([start, mid, end]);
        return curve
            .getPoints(48)
            .map((p) => p.toArray() as [number, number, number]);
    }, [from, to]);

    // Traveling pulse marker along the skip arc.
    const markerRef = React.useRef<THREE.Mesh>(null);
    const curveRef = React.useRef<THREE.CatmullRomCurve3>(null);
    React.useEffect(() => {
        const start = new THREE.Vector3(...from.position);
        const end = new THREE.Vector3(...to.position);
        const mid = start.clone().lerp(end, 0.5);
        mid.y += 1.4 + Math.abs(start.x) * 0.05;
        mid.z += 0.6;
        curveRef.current = new THREE.CatmullRomCurve3([start, mid, end]);
    }, [from, to]);

    useFrame((state) => {
        if (!markerRef.current || !curveRef.current) return;
        const t = ((state.clock.elapsedTime * 0.35 + index * 0.2) % 1);
        const p = curveRef.current.getPoint(t);
        markerRef.current.position.copy(p);
    });

    return (
        <group>
            <Line
                points={pts}
                color={SKIP}
                lineWidth={1.3}
                dashed
                dashSize={0.18}
                gapSize={0.12}
                transparent
                opacity={0.8}
            />
            <mesh ref={markerRef}>
                <sphereGeometry args={[0.06, 12, 12]} />
                <meshBasicMaterial color={SKIP} toneMapped={false} />
            </mesh>
        </group>
    );
}
