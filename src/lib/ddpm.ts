/**
 * Minimal DDPM-style diffusion helpers working in normalized image space [-1, 1].
 *
 * Forward process (Ho et al., 2020):
 *   q(x_t | x_0) = N(sqrt(alphaBar_t) * x_0, (1 - alphaBar_t) * I)
 *   => x_t = sqrt(alphaBar_t) * x_0 + sqrt(1 - alphaBar_t) * epsilon,  eps ~ N(0, I)
 *
 * True posterior (used for the "ideal denoiser" reverse path):
 *   q(x_{t-1} | x_t, x_0) = N( mu_tilde_t, beta_tilde_t * I )
 *   mu_tilde_t   = (sqrt(alphaBar_{t-1}) * beta_t / (1 - alphaBar_t)) * x_0
 *                + (sqrt(alpha_t) * (1 - alphaBar_{t-1}) / (1 - alphaBar_t)) * x_t
 *   beta_tilde_t = ((1 - alphaBar_{t-1}) / (1 - alphaBar_t)) * beta_t
 *
 * Operating on a flat Float32Array of length 3*N (RGB channels, row-major).
 */

export interface Schedule {
    T: number;
    beta: Float32Array;       // size T
    alpha: Float32Array;      // size T  (alpha_t = 1 - beta_t)
    alphaBar: Float32Array;   // size T  (cumulative product of alpha)
}

/** Linear beta schedule as in the original DDPM paper. */
export function makeLinearSchedule(
    T: number,
    betaStart = 1e-4,
    betaEnd = 0.02
): Schedule {
    const beta = new Float32Array(T);
    const alpha = new Float32Array(T);
    const alphaBar = new Float32Array(T);
    let cum = 1;
    for (let t = 0; t < T; t++) {
        const b = betaStart + (betaEnd - betaStart) * (t / Math.max(1, T - 1));
        beta[t] = b;
        alpha[t] = 1 - b;
        cum *= 1 - b;
        alphaBar[t] = cum;
    }
    return { T, beta, alpha, alphaBar };
}

/**
 * For a short demo (T ~ 60) the standard linear schedule barely adds any noise
 * to x_0 at t=T. We use a cosine schedule (Nichol & Dhariwal, 2021) so the
 * terminal distribution is closer to pure Gaussian even with few steps.
 */
export function makeCosineSchedule(T: number, s = 0.008): Schedule {
    const beta = new Float32Array(T);
    const alpha = new Float32Array(T);
    const alphaBar = new Float32Array(T);

    const f = (t: number) =>
        Math.cos(((t / T + s) / (1 + s)) * (Math.PI / 2)) ** 2;

    const f0 = f(0);
    for (let t = 0; t < T; t++) {
        const abarCurr = f(t + 1) / f0;
        const abarPrev = f(t) / f0;
        // beta_t = 1 - alphaBar_t / alphaBar_{t-1}, clipped like the paper.
        const b = Math.min(0.999, Math.max(1e-5, 1 - abarCurr / abarPrev));
        beta[t] = b;
        alpha[t] = 1 - b;
        alphaBar[t] = abarCurr;
    }
    return { T, beta, alpha, alphaBar };
}

/* ---------- Gaussian RNG (Box-Muller) ---------- */

let spare: number | null = null;
export function randn(): number {
    if (spare !== null) {
        const v = spare;
        spare = null;
        return v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    spare = z1;
    return z0;
}

/* ---------- image <-> tensor helpers ---------- */

/** Convert an RGBA ImageData to a flat Float32Array in [-1, 1] (RGB only). */
export function imageDataToTensor(img: ImageData): Float32Array {
    const n = img.width * img.height;
    const out = new Float32Array(n * 3);
    const data = img.data;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
        out[i * 3] = data[j] / 127.5 - 1;
        out[i * 3 + 1] = data[j + 1] / 127.5 - 1;
        out[i * 3 + 2] = data[j + 2] / 127.5 - 1;
    }
    return out;
}

/** Write a tensor in [-1, 1] back into an ImageData (clamped). */
export function tensorToImageData(tensor: Float32Array, img: ImageData) {
    const data = img.data;
    const n = img.width * img.height;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
        data[j] = clamp255((tensor[i * 3] + 1) * 127.5);
        data[j + 1] = clamp255((tensor[i * 3 + 1] + 1) * 127.5);
        data[j + 2] = clamp255((tensor[i * 3 + 2] + 1) * 127.5);
        data[j + 3] = 255;
    }
}

function clamp255(v: number) {
    if (v < 0) return 0;
    if (v > 255) return 255;
    return v | 0;
}

/* ---------- DDPM operations ---------- */

/**
 * Sample x_t directly from x_0 using a shared Gaussian epsilon.
 *   x_t = sqrt(alphaBar_t) * x_0 + sqrt(1 - alphaBar_t) * eps
 *
 * Returns a fresh Float32Array; callers may reuse eps for temporally coherent
 * trajectories (so the user sees a smooth noise-up instead of flicker).
 */
export function forwardSample(
    x0: Float32Array,
    eps: Float32Array,
    alphaBarT: number
): Float32Array {
    const out = new Float32Array(x0.length);
    const a = Math.sqrt(alphaBarT);
    const b = Math.sqrt(1 - alphaBarT);
    for (let i = 0; i < x0.length; i++) {
        out[i] = a * x0[i] + b * eps[i];
    }
    return out;
}

/**
 * Reverse posterior mean q(x_{t-1} | x_t, x_0), computed analytically because
 * we know the ground-truth x_0 (the "ideal denoiser" regime).
 *
 *   mu = (sqrt(abar_{t-1}) * beta_t / (1 - abar_t)) * x_0
 *      + (sqrt(alpha_t)    * (1 - abar_{t-1}) / (1 - abar_t)) * x_t
 *
 * We use this mean deterministically (without adding sigma*z) so the reverse
 * animation is visually stable end-to-end.
 */
export function reversePosteriorMean(
    x0: Float32Array,
    xt: Float32Array,
    t: number,
    schedule: Schedule
): Float32Array {
    const abarT = schedule.alphaBar[t];
    const abarPrev = t > 0 ? schedule.alphaBar[t - 1] : 1;
    const beta = schedule.beta[t];
    const alpha = schedule.alpha[t];

    const coefX0 = (Math.sqrt(abarPrev) * beta) / (1 - abarT);
    const coefXt = (Math.sqrt(alpha) * (1 - abarPrev)) / (1 - abarT);

    const out = new Float32Array(x0.length);
    for (let i = 0; i < x0.length; i++) {
        out[i] = coefX0 * x0[i] + coefXt * xt[i];
    }
    return out;
}

/** Fresh Gaussian noise tensor of the same shape as x0. */
export function randomNoiseLike(x0: Float32Array): Float32Array {
    const out = new Float32Array(x0.length);
    for (let i = 0; i < out.length; i++) out[i] = randn();
    return out;
}
