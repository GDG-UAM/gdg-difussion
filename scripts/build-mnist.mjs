// Build script: fetch MNIST training images, extract a subset, and write a
// compact binary to public/mnist-subset.bin for the browser to load at runtime.
//
// Binary layout (all little-endian):
//   uint32  N         number of samples
//   uint8   labels[N] class labels 0..9
//   uint8   pixels[N * 784]  row-major, [0, 255]
//
// Run once: `node scripts/build-mnist.mjs`
// It is idempotent; re-running overwrites the output.

import https from "node:https";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const IMAGES_URL =
    "https://storage.googleapis.com/cvdf-datasets/mnist/train-images-idx3-ubyte.gz";
const LABELS_URL =
    "https://storage.googleapis.com/cvdf-datasets/mnist/train-labels-idx1-ubyte.gz";

const N_SAMPLES = Number(process.env.N_SAMPLES || 600);

function fetchGz(url) {
    return new Promise((resolve, reject) => {
        https
            .get(url, (res) => {
                if (res.statusCode !== 200) {
                    reject(new Error(`HTTP ${res.statusCode} for ${url}`));
                    return;
                }
                const chunks = [];
                res.pipe(zlib.createGunzip())
                    .on("data", (c) => chunks.push(c))
                    .on("end", () => resolve(Buffer.concat(chunks)))
                    .on("error", reject);
            })
            .on("error", reject);
    });
}

const main = async () => {
    console.log(`[build-mnist] fetching ${N_SAMPLES} samples...`);
    const [images, labels] = await Promise.all([
        fetchGz(IMAGES_URL),
        fetchGz(LABELS_URL),
    ]);

    // IDX3: 16-byte header, then pixels.
    // magic(4) | count(4) | rows(4) | cols(4)
    const imgMagic = images.readUInt32BE(0);
    const imgCount = images.readUInt32BE(4);
    const rows = images.readUInt32BE(8);
    const cols = images.readUInt32BE(12);
    if (imgMagic !== 2051 || rows !== 28 || cols !== 28) {
        throw new Error(`bad idx3 header: magic=${imgMagic} rows=${rows} cols=${cols}`);
    }

    // IDX1: 8-byte header.
    const lblMagic = labels.readUInt32BE(0);
    const lblCount = labels.readUInt32BE(4);
    if (lblMagic !== 2049) throw new Error(`bad idx1 magic: ${lblMagic}`);
    if (imgCount !== lblCount)
        throw new Error(`mismatch count ${imgCount} vs ${lblCount}`);

    const N = Math.min(N_SAMPLES, imgCount);

    // Select a balanced subset: ~N/10 per digit class.
    const perClass = Math.ceil(N / 10);
    const bins = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < imgCount && bins.some((b) => b.length < perClass); i++) {
        const lbl = labels[8 + i];
        if (bins[lbl].length < perClass) bins[lbl].push(i);
    }
    const indices = bins.flat().slice(0, N);

    const out = Buffer.alloc(4 + N + N * 784);
    out.writeUInt32LE(N, 0);
    for (let k = 0; k < N; k++) {
        const srcIdx = indices[k];
        out[4 + k] = labels[8 + srcIdx];
        const srcStart = 16 + srcIdx * 784;
        images.copy(out, 4 + N + k * 784, srcStart, srcStart + 784);
    }

    const outPath = path.join(__dirname, "..", "public", "mnist-subset.bin");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, out);

    const kb = (out.length / 1024).toFixed(1);
    console.log(
        `[build-mnist] wrote ${N} samples (balanced per class) -> ${outPath} (${kb} KB)`
    );
};

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
