"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { WirePlate, BlueprintLabel, FlowRail } from "../maquette/Primitives";

/**
 * A compact wireframe U-Net drawn inside the diffusion-model scene.
 * Encoder tapers down on the left, bottleneck at the bottom, decoder rises
 * on the right. Skip connections cross horizontally.
 *
 * Clicking this group opens the deeper /unet page from the parent.
 */
interface CompactUnetProps {
    center: [number, number, number];
    highlighted: boolean;
    onSelect: () => void;
    onHover: (h: boolean) => void;
}

const ACCENT_ENC = "#7fa8ff";
const ACCENT_BOT = "#b79dff";
const ACCENT_DEC = "#ff6b6b";
const ACCENT_SKIP = "#ffd166";

// Positions relative to the component's center, forming a U.
// [id, [x, y, z], [w, h, d], accent]
const LAYERS: Array<{
    id: string;
    pos: [number, number, number];
    size: [number, number, number];
    accent: string;
}> = [
    { id: "enc1", pos: [-2.5, 0.9, 0], size: [0.9, 0.7, 0.5], accent: ACCENT_ENC },
    { id: "enc2", pos: [-2.5, 0.1, 0], size: [0.7, 0.6, 0.7], accent: ACCENT_ENC },
    { id: "enc3", pos: [-2.5, -0.7, 0], size: [0.55, 0.55, 0.9], accent: ACCENT_ENC },
    { id: "bot", pos: [0, -1.5, 0], size: [1.0, 0.45, 1.2], accent: ACCENT_BOT },
    { id: "dec3", pos: [2.5, -0.7, 0], size: [0.55, 0.55, 0.9], accent: ACCENT_DEC },
    { id: "dec2", pos: [2.5, 0.1, 0], size: [0.7, 0.6, 0.7], accent: ACCENT_DEC },
    { id: "dec1", pos: [2.5, 0.9, 0], size: [0.9, 0.7, 0.5], accent: ACCENT_DEC },
];

const FLOW_EDGES: Array<[string, string]> = [
    ["enc1", "enc2"],
    ["enc2", "enc3"],
    ["enc3", "bot"],
    ["bot", "dec3"],
    ["dec3", "dec2"],
    ["dec2", "dec1"],
];
const SKIP_EDGES: Array<[string, string]> = [
    ["enc1", "dec1"],
    ["enc2", "dec2"],
    ["enc3", "dec3"],
];

export function CompactUnet({
    center,
    highlighted,
    onSelect,
    onHover,
}: CompactUnetProps) {
    const groupRef = React.useRef<THREE.Group>(null);
    const phase = React.useRef(Math.random() * Math.PI * 2);

    // Gentle idle motion on the whole group.
    useFrame((state) => {
        if (!groupRef.current) return;
        groupRef.current.rotation.y =
            0.06 * Math.sin(state.clock.elapsedTime * 0.35 + phase.current);
    });

    const layerMap = React.useMemo(
        () => Object.fromEntries(LAYERS.map((l) => [l.id, l])),
        []
    );

    const skipCurves = React.useMemo(() => {
        return SKIP_EDGES.map(([a, b]) => {
            const la = layerMap[a].pos;
            const lb = layerMap[b].pos;
            const start = new THREE.Vector3(...la);
            const end = new THREE.Vector3(...lb);
            const mid = start.clone().lerp(end, 0.5);
            mid.y += 0.5;
            mid.z += 0.4;
            const curve = new THREE.CatmullRomCurve3([start, mid, end]);
            const pts = curve.getPoints(24).map((p) => p.toArray() as [number, number, number]);
            return pts;
        });
    }, [layerMap]);

    return (
        <group
            ref={groupRef}
            position={center}
            onClick={(e) => {
                e.stopPropagation();
                onSelect();
            }}
            onPointerOver={(e) => {
                e.stopPropagation();
                onHover(true);
                document.body.style.cursor = "pointer";
            }}
            onPointerOut={(e) => {
                e.stopPropagation();
                onHover(false);
                document.body.style.cursor = "auto";
            }}
        >
            {/* bounding label */}
            <group position={[0, 1.7, 0]}>
                <BlueprintLabel accent={ACCENT_BOT} sublabel="click -> /unet">
                    U-Net  ε<sub>θ</sub>(x<sub>t</sub>, t)
                </BlueprintLabel>
            </group>

            {/* layer plates */}
            {LAYERS.map((l) => (
                <group key={l.id} position={l.pos}>
                    <WirePlate
                        size={l.size}
                        accent={l.accent}
                        fillOpacity={highlighted ? 0.12 : 0.04}
                        outlineOpacity={highlighted ? 0.95 : 0.6}
                        highlighted={highlighted}
                    />
                </group>
            ))}

            {/* main flow inside the U */}
            {FLOW_EDGES.map(([a, b], i) => (
                <FlowRail
                    key={`f-${i}`}
                    from={layerMap[a].pos}
                    to={layerMap[b].pos}
                    accent={ACCENT_ENC}
                    pulse={false}
                    arrow={false}
                />
            ))}

            {/* skip connections */}
            {skipCurves.map((pts, i) => (
                <Line
                    key={`s-${i}`}
                    points={pts}
                    color={ACCENT_SKIP}
                    lineWidth={1.3}
                    dashed
                    dashSize={0.14}
                    gapSize={0.1}
                    transparent
                    opacity={0.75}
                />
            ))}
        </group>
    );
}
