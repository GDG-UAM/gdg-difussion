/**
 * Load the MNIST subset shipped at /mnist-subset.bin (built by
 * scripts/build-mnist.mjs) and decode it into a Float32Array normalized to
 * [-1, 1] so it lives in the same image space used by the sampler.
 *
 * Binary layout: uint32 N, uint8 labels[N], uint8 pixels[N*784].
 */

export interface MnistDataset {
    N: number;
    dim: number; // 784
    labels: Uint8Array;
    /** Samples stacked as [N, 784] in Float32Array, values in [-1, 1]. */
    data: Float32Array;
}

export async function loadMnistSubset(
    url = "/mnist-subset.bin"
): Promise<MnistDataset> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`failed to fetch ${url}: ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    const view = new DataView(
        buf.buffer,
        buf.byteOffset,
        buf.byteLength
    );
    const N = view.getUint32(0, true);
    const labels = new Uint8Array(buf.buffer, buf.byteOffset + 4, N);
    const px = new Uint8Array(buf.buffer, buf.byteOffset + 4 + N, N * 784);

    const data = new Float32Array(N * 784);
    for (let i = 0; i < data.length; i++) {
        // MNIST pixels are in [0, 255] with black background (0) and bright
        // strokes (255). Normalize to [-1, 1] exactly as a DDPM would.
        data[i] = px[i] / 127.5 - 1;
    }

    return { N, dim: 784, labels: new Uint8Array(labels), data };
}
