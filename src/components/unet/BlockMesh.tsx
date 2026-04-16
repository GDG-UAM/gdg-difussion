"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import type { UnetBlock, UnetOp } from "@/lib/unet-data";
import { BlueprintLabel, WirePlate } from "@/components/maquette/Primitives";

interface BlockMeshProps {
    block: UnetBlock;
    selectedId: string | null;
    hoveredId: string | null;
    onSelect: (id: string | null) => void;
    onHover: (id: string | null) => void;
    /** -1 = no flow; otherwise [0..1] traveling activation. */
    dataFlow: number;
}

// Tight stacking so 8-9 ops per block fit within a compact column.
const OP_STEP = 0.26;
const OP_LABEL_OFFSET_X = 0.2;

/**
 * Renders a single U-Net block as a vertical stack of wireframe op plates.
 * Each op (conv, GroupNorm, SiLU, pool, attention, ...) is individually
 * clickable and hoverable, with its own InfoPanel entry on the side.
 *
 * A faint outer container and the block's header label sit around the
 * stack so students can still read "Enc 1" or "Bottleneck" at a glance.
 */
export function BlockMesh({
    block,
    selectedId,
    hoveredId,
    onSelect,
    onHover,
    dataFlow,
}: BlockMeshProps) {
    const groupRef = React.useRef<THREE.Group>(null);
    const baseY = block.position[1];
    const phase = React.useMemo(() => Math.random() * Math.PI * 2, []);

    useFrame((state) => {
        if (!groupRef.current) return;
        const t = state.clock.elapsedTime;
        // Gentle breathing motion.
        groupRef.current.position.y = baseY + Math.sin(t * 0.7 + phase) * 0.04;
    });

    const stackHeight = (block.ops.length - 1) * OP_STEP;
    const topY = stackHeight / 2;
    // Outer container dimensions. Width tracks the widest op; depth ditto.
    const maxOpW = block.ops.reduce((m, o) => Math.max(m, o.size[0]), 0);
    const maxOpD = block.ops.reduce((m, o) => Math.max(m, o.size[2]), 0);
    const containerSize: [number, number, number] = [
        maxOpW + 0.45,
        stackHeight + 0.6,
        maxOpD + 0.35,
    ];

    const blockHighlighted =
        selectedId === block.id ||
        hoveredId === block.id ||
        block.ops.some((o) => o.id === selectedId || o.id === hoveredId);

    return (
        <group ref={groupRef} position={block.position}>
            {/* outer faint container */}
            <WirePlate
                size={containerSize}
                accent={block.accent}
                fillOpacity={blockHighlighted ? 0.05 : 0.02}
                outlineOpacity={blockHighlighted ? 0.55 : 0.25}
            />

            {/* block header label above */}
            <group position={[0, containerSize[1] / 2 + 0.4, 0]}>
                <BlueprintLabel
                    accent={block.accent}
                    sublabel={`${block.resolution}  ·  ${block.channels}ch`}
                >
                    {block.label}
                </BlueprintLabel>
            </group>

            {/* op plates */}
            {block.ops.map((op, i) => {
                const localY = topY - i * OP_STEP;
                const active = selectedId === op.id || hoveredId === op.id;
                return (
                    <OpPlate
                        key={op.id}
                        op={op}
                        localY={localY}
                        active={active}
                        dataFlowActive={
                            dataFlow >= 0 && isFlowOn(block.id, dataFlow)
                        }
                        onSelect={() => onSelect(op.id)}
                        onHover={(h) => onHover(h ? op.id : null)}
                    />
                );
            })}
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* OpPlate: a thin wireframe rectangle + tiny label                    */
/* ------------------------------------------------------------------ */

function OpPlate({
    op,
    localY,
    active,
    dataFlowActive,
    onSelect,
    onHover,
}: {
    op: UnetOp;
    localY: number;
    active: boolean;
    dataFlowActive: boolean;
    onSelect: () => void;
    onHover: (h: boolean) => void;
}) {
    const fillOpacity = active ? 0.22 : dataFlowActive ? 0.14 : 0.06;
    const outlineOpacity = active ? 1 : dataFlowActive ? 0.85 : 0.55;

    return (
        <group
            position={[0, localY, 0]}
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
            <WirePlate
                size={op.size}
                accent={op.accent}
                fillOpacity={fillOpacity}
                outlineOpacity={outlineOpacity}
                highlighted={active}
            />
            {/* leader tick mark + op label to the right of the plate */}
            <group
                position={[op.size[0] / 2 + OP_LABEL_OFFSET_X, 0, 0]}
            >
                <Line
                    points={[
                        [-OP_LABEL_OFFSET_X + 0.02, 0, 0],
                        [-0.02, 0, 0],
                    ]}
                    color={op.accent}
                    lineWidth={1}
                    transparent
                    opacity={active ? 0.9 : 0.5}
                />
                <BlueprintLabel accent={op.accent}>{op.label}</BlueprintLabel>
            </group>
        </group>
    );
}

/* ------------------------------------------------------------------ */
/* Flow-order helper: given a global [0..1] progress, determine if the */
/* active signal is currently inside a given block group.              */
/* ------------------------------------------------------------------ */
const FLOW_ORDER = [
    "input",
    "enc1",
    "enc2",
    "enc3",
    "bottleneck",
    "dec3",
    "dec2",
    "dec1",
    "output",
];

function isFlowOn(groupId: string, progress: number): boolean {
    const idx = FLOW_ORDER.indexOf(groupId);
    if (idx < 0) return false;
    const step = 1 / (FLOW_ORDER.length - 1);
    const p = idx * step;
    return Math.abs(progress - p) < step * 0.5;
}
