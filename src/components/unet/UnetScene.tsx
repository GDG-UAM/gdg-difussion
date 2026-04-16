"use client";

import * as React from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { BlockMesh } from "./BlockMesh";
import { Connections } from "./Connections";
import { UNET_BLOCKS } from "@/lib/unet-data";
import { GridFloor, SceneLights } from "@/components/maquette/Primitives";

interface UnetSceneProps {
    selected: string | null;
    hovered: string | null;
    onSelect: (id: string | null) => void;
    onHover: (id: string | null) => void;
    dataFlow: number;
    autoRotate: boolean;
}

/**
 * Blueprint-style U-Net scene. Each block is a vertical stack of op plates
 * (conv, norm, SiLU, pool, attention, etc.). The U-shape emerges from the
 * block positions, not from the block outlines themselves.
 */
export function UnetScene({
    selected,
    hovered,
    onSelect,
    onHover,
    dataFlow,
    autoRotate,
}: UnetSceneProps) {
    return (
        <Canvas
            camera={{ position: [0, 0, 22], fov: 48 }}
            gl={{ antialias: true, alpha: true }}
            onPointerMissed={() => onSelect(null)}
            style={{ background: "transparent" }}
        >
            <SceneLights />
            <GridFloor y={-9} />

            <Connections dataFlow={dataFlow} />

            {UNET_BLOCKS.map((b) => (
                <BlockMesh
                    key={b.id}
                    block={b}
                    selectedId={selected}
                    hoveredId={hovered}
                    onSelect={onSelect}
                    onHover={onHover}
                    dataFlow={dataFlow}
                />
            ))}

            <OrbitControls
                enablePan={false}
                minDistance={10}
                maxDistance={40}
                maxPolarAngle={Math.PI * 0.9}
                autoRotate={autoRotate}
                autoRotateSpeed={0.5}
                target={[0, -0.5, 0]}
            />
        </Canvas>
    );
}
