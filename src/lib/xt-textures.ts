/**
 * Build THREE.CanvasTexture objects showing a real x_t sample at a given
 * noise level. Used as the texture on the frosted glass panels of the
 * diffusion maquette so the tiles display actual data, not placeholder
 * colors.
 *
 * The sample is loaded from the MNIST subset that the main demo already
 * uses, so the visualization is consistent with what the sampler produces.
 */

import * as THREE from "three";
import { loadMnistSubset, type MnistDataset } from "./mnist";
import { makeCosineSchedule, randn } from "./ddpm";

let cachedDataset: MnistDataset | null = null;

async function getDataset() {
    if (!cachedDataset) cachedDataset = await loadMnistSubset();
    return cachedDataset;
}

/**
 * Return 5 textures corresponding to x_t at noise levels
 * [1.0, 0.75, 0.5, 0.25, 0.0] applied to a single MNIST sample.
 *
 * The `kind` flag controls whether the renderer tints the pixels as:
 *   - "white": white strokes on black (forward samples)
 *   - "blue":  cool blue tint (reverse samples — to read as "being generated")
 */
export async function buildXtTextures(
    kind: "white" | "blue",
    tileSize = 128,
    digitClass = 8
): Promise<THREE.CanvasTexture[]> {
    const ds = await getDataset();
    // pick the first sample matching the requested class if possible
    let idx = 0;
    for (let i = 0; i < ds.N; i++) {
        if (ds.labels[i] === digitClass) {
            idx = i;
            break;
        }
    }
    const x0 = ds.data.subarray(idx * ds.dim, (idx + 1) * ds.dim); // [-1,1]

    const T = 50;
    const schedule = makeCosineSchedule(T);

    // Forward row reads left->right as 0 -> T (clean -> noise).
    // Reverse row reads left->right as T -> 0 (noise -> clean).
    const ts =
        kind === "white"
            ? [0, Math.floor(T / 4), Math.floor(T / 2), Math.floor((3 * T) / 4), T - 1]
            : [T - 1, Math.floor((3 * T) / 4), Math.floor(T / 2), Math.floor(T / 4), 0];

    // Pre-sample a single shared noise vector so the progression is
    // temporally coherent (the "blur" grows from the same random field).
    const eps = new Float32Array(x0.length);
    for (let i = 0; i < eps.length; i++) eps[i] = randn();

    const textures: THREE.CanvasTexture[] = [];
    for (const t of ts) {
        const abar = schedule.alphaBar[t];
        const a = Math.sqrt(abar);
        const b = Math.sqrt(1 - abar);
        const xt = new Float32Array(x0.length);
        for (let i = 0; i < xt.length; i++) xt[i] = a * x0[i] + b * eps[i];
        textures.push(tensorToTexture(xt, tileSize, kind));
    }
    return textures;
}

function tensorToTexture(
    tensor: Float32Array,
    tileSize: number,
    kind: "white" | "blue"
): THREE.CanvasTexture {
    // tensor is a 28x28 float in [-1,1]. We upscale to tileSize with nearest
    // neighbour (pixelated) via a manual paint to a CanvasImage.
    const src = 28;
    const canvas = document.createElement("canvas");
    canvas.width = tileSize;
    canvas.height = tileSize;
    const ctx = canvas.getContext("2d")!;
    // scale factor
    const scale = tileSize / src;

    const img = ctx.createImageData(tileSize, tileSize);
    const d = img.data;
    for (let py = 0; py < tileSize; py++) {
        const sy = Math.min(src - 1, (py / scale) | 0);
        for (let px = 0; px < tileSize; px++) {
            const sx = Math.min(src - 1, (px / scale) | 0);
            const v = tensor[sy * src + sx];
            const g = Math.max(0, Math.min(1, (v + 1) * 0.5));
            const idx = (py * tileSize + px) * 4;
            if (kind === "blue") {
                // cool tint for reverse samples
                d[idx] = Math.round(g * 210);
                d[idx + 1] = Math.round(g * 225);
                d[idx + 2] = Math.round(g * 255);
            } else {
                const v255 = Math.round(g * 255);
                d[idx] = v255;
                d[idx + 1] = v255;
                d[idx + 2] = v255;
            }
            d[idx + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}
