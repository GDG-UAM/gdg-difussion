"use client";

import * as React from "react";
import { Line } from "@react-three/drei";
import { makeCosineSchedule } from "@/lib/ddpm";
import { BlueprintLabel } from "../maquette/Primitives";

/**
 * The beta_t and alpha_bar_t schedules drawn as thin curves on a 3D panel.
 * Students can see how the noise addition rate varies through time.
 */
interface BetaCurveProps {
    center: [number, number, number];
    width: number;
    height: number;
    T?: number;
    onSelect: () => void;
    onHover: (h: boolean) => void;
    highlighted: boolean;
}

const ACCENT = "#ff6b6b";
const ACCENT2 = "#6be09b";

export function BetaCurve({
    center,
    width,
    height,
    T = 50,
    onSelect,
    onHover,
    highlighted,
}: BetaCurveProps) {
    const { betaCurve, alphaBarCurve } = React.useMemo(() => {
        const s = makeCosineSchedule(T);
        // beta_t peaks near 1 by cosine schedule end, so scale both to [0, 1]
        // and plot along x = t/T, y = value, z = 0, then offset.
        let maxBeta = 0;
        for (let t = 0; t < T; t++) if (s.beta[t] > maxBeta) maxBeta = s.beta[t];

        const betaCurve: [number, number, number][] = [];
        const alphaBarCurve: [number, number, number][] = [];
        for (let t = 0; t < T; t++) {
            const x = (t / (T - 1) - 0.5) * width + center[0];
            const yBeta = s.beta[t] / maxBeta;
            const yAbar = s.alphaBar[t];
            betaCurve.push([x, center[1] + yBeta * height - height / 2, center[2]]);
            alphaBarCurve.push([
                x,
                center[1] + yAbar * height - height / 2,
                center[2],
            ]);
        }
        return { betaCurve, alphaBarCurve };
    }, [T, width, height, center]);

    const axisPts = React.useMemo<[number, number, number][]>(() => {
        const hx = width / 2;
        const hy = height / 2;
        return [
            [center[0] - hx, center[1] - hy, center[2]],
            [center[0] + hx, center[1] - hy, center[2]],
        ];
    }, [center, width, height]);

    const yAxisPts = React.useMemo<[number, number, number][]>(() => {
        const hx = width / 2;
        const hy = height / 2;
        return [
            [center[0] - hx, center[1] - hy, center[2]],
            [center[0] - hx, center[1] + hy, center[2]],
        ];
    }, [center, width, height]);

    return (
        <group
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
            {/* axes */}
            <Line
                points={axisPts}
                color="#5c6576"
                lineWidth={1}
                transparent
                opacity={0.75}
            />
            <Line
                points={yAxisPts}
                color="#5c6576"
                lineWidth={1}
                transparent
                opacity={0.75}
            />
            {/* beta curve */}
            <Line
                points={betaCurve}
                color={ACCENT}
                lineWidth={highlighted ? 2.5 : 1.6}
                transparent
                opacity={highlighted ? 1 : 0.85}
            />
            {/* alpha_bar curve */}
            <Line
                points={alphaBarCurve}
                color={ACCENT2}
                lineWidth={highlighted ? 2.5 : 1.6}
                transparent
                opacity={highlighted ? 1 : 0.75}
                dashed
                dashSize={0.18}
                gapSize={0.12}
            />
            {/* title on top of the graph */}
            <group position={[center[0], center[1] + height / 2 + 0.1, center[2]]}>
                <BlueprintLabel accent={ACCENT} sublabel="cosine, T=50">
                    β<sub>t</sub>  /  ᾱ<sub>t</sub>
                </BlueprintLabel>
            </group>
            {/* axis labels */}
            <group
                position={[
                    center[0] + width / 2 + 0.25,
                    center[1] - height / 2,
                    center[2],
                ]}
            >
                <BlueprintLabel accent="#5c6576">t</BlueprintLabel>
            </group>
        </group>
    );
}
