/**
 * Non-parametric DDPM sampler.
 *
 * A real diffusion model trains a neural network to predict x_0 (or epsilon)
 * from a noisy x_t. The Bayes-optimal estimator that *any* such network
 * asymptotically approximates (given a finite training set used as the prior)
 * is:
 *
 *   x_hat_0(x_t) = E[x_0 | x_t]
 *                = sum_i  w_i(x_t) * x_0^(i)
 *
 *   w_i(x_t) proportional to  p(x_t | x_0^(i))
 *            = N(x_t;  sqrt(abar_t) * x_0^(i),  (1 - abar_t) I)
 *
 * Equivalently in log-space:
 *
 *   log w_i = - || x_t - sqrt(abar_t) * x_0^(i) ||^2  /  (2 * (1 - abar_t))
 *
 * Then the reverse step uses the standard DDPM posterior:
 *
 *   q(x_{t-1} | x_t, x_0)  with x_0 replaced by x_hat_0(x_t).
 *
 * This is a mathematically faithful diffusion sampler: identical to what a
 * perfectly trained U-Net (with the same training distribution) would produce,
 * but without any neural network. It is also the foundation of recent
 * "analytic DPM" / non-parametric score matching work.
 */

import { Schedule, randn } from "./ddpm";

export interface SampleState {
    /** Current latent, shape [dim]. */
    xt: Float32Array;
    /** Estimated denoised x_0 at this step, shape [dim]. */
    xHat0: Float32Array;
    /** Top-K dataset samples contributing most to the estimate. */
    topIndices: Int32Array;
    /** Softmax weights of the topIndices, normalized. */
    topWeights: Float32Array;
    /** Current time step t (descending from T-1 to 0). */
    t: number;
}

export interface SamplerOptions {
    schedule: Schedule;
    /** Dataset tensor: [N, dim] in [-1, 1]. */
    dataset: Float32Array;
    N: number;
    dim: number;
    /** Number of top neighbors to surface per step (for visualization). */
    topK?: number;
    /** Stochastic reverse (true DDPM) vs deterministic (DDIM-like). */
    stochastic?: boolean;
    /** Numerical safety floor for (1 - abar_t). */
    eps?: number;
}

export class NonParametricSampler {
    readonly schedule: Schedule;
    readonly dataset: Float32Array;
    readonly N: number;
    readonly dim: number;
    readonly topK: number;
    readonly stochastic: boolean;
    readonly eps: number;

    private logW: Float32Array; // reused buffer of log-weights, size N
    private normSq: Float32Array; // precomputed ||x_0^(i)||^2, size N

    constructor(opts: SamplerOptions) {
        this.schedule = opts.schedule;
        this.dataset = opts.dataset;
        this.N = opts.N;
        this.dim = opts.dim;
        this.topK = opts.topK ?? 3;
        this.stochastic = opts.stochastic ?? true;
        this.eps = opts.eps ?? 1e-5;

        this.logW = new Float32Array(this.N);

        // Precompute ||x_0^(i)||^2 once.
        this.normSq = new Float32Array(this.N);
        for (let i = 0; i < this.N; i++) {
            let s = 0;
            const base = i * this.dim;
            for (let d = 0; d < this.dim; d++) {
                const v = this.dataset[base + d];
                s += v * v;
            }
            this.normSq[i] = s;
        }
    }

    /** Draw an initial x_T ~ N(0, I). */
    initialNoise(): Float32Array {
        const out = new Float32Array(this.dim);
        for (let i = 0; i < this.dim; i++) out[i] = randn();
        return out;
    }

    /**
     * Compute the Bayes-optimal posterior estimate x_hat_0 = E[x_0 | x_t] plus
     * the normalized weight of each training sample. Returns the indices &
     * weights of the top-K neighbors for visualization.
     *
     *   ||x_t - a * x_0^(i)||^2 = ||x_t||^2 - 2a * <x_t, x_0^(i)> + a^2 * ||x_0^(i)||^2
     *
     * We omit the ||x_t||^2 term because it is constant over i and the
     * log-sum-exp / softmax is shift-invariant.
     */
    estimateX0(
        xt: Float32Array,
        t: number
    ): {
        xHat0: Float32Array;
        topIndices: Int32Array;
        topWeights: Float32Array;
    } {
        const abar = this.schedule.alphaBar[t];
        const a = Math.sqrt(abar);
        const sigma2 = Math.max(this.eps, 1 - abar);

        const logW = this.logW;
        let maxLog = -Infinity;

        // Compute <x_t, x_0^(i)> and the squared distance for every sample.
        for (let i = 0; i < this.N; i++) {
            const base = i * this.dim;
            let dot = 0;
            for (let d = 0; d < this.dim; d++) {
                dot += xt[d] * this.dataset[base + d];
            }
            // dropped ||x_t||^2 (constant in i)
            const distSqMinusXt = -2 * a * dot + a * a * this.normSq[i];
            const lw = -distSqMinusXt / (2 * sigma2);
            logW[i] = lw;
            if (lw > maxLog) maxLog = lw;
        }

        // Stable softmax.
        let Z = 0;
        for (let i = 0; i < this.N; i++) {
            const w = Math.exp(logW[i] - maxLog);
            logW[i] = w;
            Z += w;
        }
        if (Z < 1e-30) Z = 1e-30;
        const invZ = 1 / Z;

        // Weighted sum: x_hat_0 = sum_i w_i * x_0^(i).
        const xHat0 = new Float32Array(this.dim);
        for (let i = 0; i < this.N; i++) {
            const w = logW[i] * invZ;
            logW[i] = w; // normalized weight now stored in logW
            const base = i * this.dim;
            for (let d = 0; d < this.dim; d++) {
                xHat0[d] += w * this.dataset[base + d];
            }
        }

        // Top-K by weight.
        const K = Math.min(this.topK, this.N);
        const topIndices = new Int32Array(K);
        const topWeights = new Float32Array(K);
        for (let k = 0; k < K; k++) {
            let best = -1;
            let bestW = -Infinity;
            for (let i = 0; i < this.N; i++) {
                const w = logW[i];
                if (w > bestW) {
                    // skip already-picked
                    let already = false;
                    for (let j = 0; j < k; j++) {
                        if (topIndices[j] === i) {
                            already = true;
                            break;
                        }
                    }
                    if (!already) {
                        best = i;
                        bestW = w;
                    }
                }
            }
            topIndices[k] = best;
            topWeights[k] = bestW;
        }

        return { xHat0, topIndices, topWeights };
    }

    /**
     * Reverse step: given x_t and the Bayesian estimate x_hat_0, sample
     * x_{t-1} using the standard DDPM posterior mean/variance.
     *
     *   mu = (sqrt(abar_{t-1}) * beta_t / (1 - abar_t)) * x_hat_0
     *      + (sqrt(alpha_t)    * (1 - abar_{t-1}) / (1 - abar_t)) * x_t
     *   var = ((1 - abar_{t-1}) / (1 - abar_t)) * beta_t
     */
    reverseStep(
        xt: Float32Array,
        xHat0: Float32Array,
        t: number
    ): Float32Array {
        const abarT = this.schedule.alphaBar[t];
        const abarPrev = t > 0 ? this.schedule.alphaBar[t - 1] : 1;
        const beta = this.schedule.beta[t];
        const alpha = this.schedule.alpha[t];

        const denom = Math.max(this.eps, 1 - abarT);
        const coefX0 = (Math.sqrt(abarPrev) * beta) / denom;
        const coefXt = (Math.sqrt(alpha) * (1 - abarPrev)) / denom;

        const out = new Float32Array(this.dim);
        for (let d = 0; d < this.dim; d++) {
            out[d] = coefX0 * xHat0[d] + coefXt * xt[d];
        }

        // Add posterior noise (stochastic DDPM). No noise at t = 0.
        if (this.stochastic && t > 0) {
            const variance = ((1 - abarPrev) / denom) * beta;
            const sigma = Math.sqrt(Math.max(0, variance));
            for (let d = 0; d < this.dim; d++) {
                out[d] += sigma * randn();
            }
        }
        return out;
    }

    /** Run one full reverse pass, yielding per-step snapshots. */
    *sample(initial?: Float32Array): Generator<SampleState> {
        let xt = initial ?? this.initialNoise();
        const T = this.schedule.T;

        for (let t = T - 1; t >= 0; t--) {
            const { xHat0, topIndices, topWeights } = this.estimateX0(xt, t);
            yield { xt, xHat0, topIndices, topWeights, t };
            xt = this.reverseStep(xt, xHat0, t);
        }
        // Final snapshot (clean).
        const last = this.estimateX0(xt, 0);
        yield {
            xt,
            xHat0: last.xHat0,
            topIndices: last.topIndices,
            topWeights: last.topWeights,
            t: -1,
        };
    }
}
