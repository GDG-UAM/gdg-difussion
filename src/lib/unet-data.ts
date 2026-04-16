/**
 * Structural description of a 3-level U-Net, now exposed as a list of
 * composite "blocks" (enc1, enc2, ..., dec1) each containing a stack of
 * atomic operations (conv 3x3, GroupNorm, SiLU, pool, self-attention, ...).
 *
 * Every atomic op has its own intuition + LaTeX formula so students can
 * click on the exact layer they care about instead of a generic "encoder
 * block" label.
 *
 * Geometry notes:
 *   - block.position is the CENTRE of the block group in world units
 *   - inside a block, ops stack along the local y axis (top -> bottom)
 *   - op size.width tracks the block's spatial resolution (bigger = higher
 *     resolution); height is fixed at 0.22; depth scales with channels
 */

export type BlockKind =
    | "input"
    | "time"
    | "down"
    | "bottleneck"
    | "up"
    | "output";

export type OpKind =
    | "conv"
    | "norm"
    | "silu"
    | "t_inject"
    | "pool"
    | "upsample"
    | "concat"
    | "attention"
    | "residual"
    | "proj"
    | "sinusoidal"
    | "linear"
    | "tensor";

export interface UnetOp {
    id: string;
    groupId: string;
    kind: OpKind;
    label: string;
    /** Width x height x depth plate (height fixed, width proportional to res). */
    size: [number, number, number];
    accent: string;
    title: string;
    intuition: string;
    detail?: string;
    mathLatex: string;
    /** Vertical index within the block stack (0 = top). */
    opIndex: number;
}

export interface UnetBlock {
    id: string;
    kind: BlockKind;
    label: string;
    position: [number, number, number];
    resolution: string;
    channels: number;
    accent: string;
    /** Used to route skip connections; lower = higher spatial resolution. */
    level: number;
    ops: UnetOp[];
}

const BLUE = "#7fa8ff";
const PURPLE = "#b79dff";
const RED = "#ff6b6b";
const YELLOW = "#ffd166";
const SKIP = "#ffd166";
const GREEN = "#6be09b";
const NEUTRAL = "#c5cfe0";

/* --- shared op factories -------------------------------------------- */

// Each level gets a width scaled from its resolution and a depth scaled
// from its channel count so the block's physical footprint reads as
// "smaller & thicker = deeper feature".
function levelFootprint(resPx: number, channels: number): [number, number] {
    // widthScale: 28 -> 1.0, 14 -> 0.75, 7 -> 0.55
    const width = 0.4 + (resPx / 28) * 1.1;
    // depthScale: 64 -> 0.25, 128 -> 0.35, 256 -> 0.5
    const depth = 0.2 + Math.log2(channels / 32) * 0.08;
    return [width * 1.4, depth * 0.9];
}

function conv3x3(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number,
    ordinal: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_conv${ordinal}`,
        groupId,
        kind: "conv",
        label: `conv 3x3`,
        size: [w, 0.22, d],
        accent,
        title: `Conv 3x3  (${resPx}x${resPx}, ${channels} canales)`,
        intuition:
            "Un filtro aprendido de 3x3 que recorre la imagen mirando cada pixel y sus 8 vecinos. Cada filtro se especializa en un patron (bordes, curvas, manchas). Hay tantos filtros como canales de salida.",
        detail:
            "Padding 1 para conservar resolucion. Los pesos se comparten en toda la imagen — por eso las convnets generalizan tan bien.",
        mathLatex:
            "(W \\ast h)_{c,i,j} = \\sum_{c',\\,du,\\,dv} W_{c,c',du,dv}\\, h_{c',\\,i+du,\\,j+dv}",
        opIndex,
    };
}

function groupNorm(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number,
    ordinal: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_gn${ordinal}`,
        groupId,
        kind: "norm",
        label: "GroupNorm",
        size: [w * 0.7, 0.12, d * 0.7],
        accent,
        title: "Group Normalization",
        intuition:
            "Divide los canales en grupos (normalmente 32) y normaliza cada grupo a media 0 y varianza 1. Estabiliza el entrenamiento sin depender del tamano de batch, a diferencia de BatchNorm.",
        detail:
            "Ventaja practica: con batches pequenos (tipico en diffusion) BatchNorm da ruido; GroupNorm no.",
        mathLatex:
            "\\hat h_{ij} = \\gamma\\,\\frac{h_{ij} - \\mu_G}{\\sqrt{\\sigma_G^2 + \\varepsilon}} + \\beta,\\quad G = \\text{grupo de canales}",
        opIndex,
    };
}

function silu(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number,
    ordinal: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_silu${ordinal}`,
        groupId,
        kind: "silu",
        label: "SiLU",
        size: [w * 0.55, 0.1, d * 0.55],
        accent,
        title: "Activacion  SiLU  (swish)",
        intuition:
            "Activacion no-lineal suave: x*sigmoid(x). Deja pasar valores positivos casi sin cambio, recorta suavemente los negativos. Es lo que permite a la red aprender funciones complejas.",
        mathLatex:
            "\\text{SiLU}(x) = x \\cdot \\sigma(x) = \\frac{x}{1 + e^{-x}}",
        opIndex,
    };
}

function tInject(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_tinj`,
        groupId,
        kind: "t_inject",
        label: "+ t_emb",
        size: [w * 0.5, 0.1, d * 0.5],
        accent: YELLOW,
        title: "Inyeccion de time embedding",
        intuition:
            "Proyectamos el vector t_emb a la dimension de canales del bloque y lo sumamos a las features. Asi el bloque sabe en que paso t esta operando — todos los filtros se pueden modular segun el tiempo.",
        mathLatex:
            "h \\leftarrow h + W_t\\, t_\\text{emb},\\quad W_t \\in \\mathbb{R}^{C \\times d_t}",
        opIndex,
    };
}

function pool(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_pool`,
        groupId,
        kind: "pool",
        label: "pool 2x2  ↓",
        size: [w * 0.85, 0.14, d * 0.85],
        accent,
        title: "Downsample  (pool 2x2)",
        intuition:
            "Reduce la resolucion a la mitad: pasa de 28x28 a 14x14, de 14x14 a 7x7, etc. La red sacrifica detalle espacial a cambio de un campo receptivo mas grande y una representacion mas abstracta.",
        detail:
            "En muchas U-Nets modernas se reemplaza por una conv con stride 2 que hace lo mismo pero con parametros aprendidos.",
        mathLatex:
            "h'_{c,i,j} = \\max_{(i',j') \\in W_{ij}} h_{c,i',j'},\\quad |W_{ij}| = 2\\times 2",
        opIndex,
    };
}

function upsample(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_up`,
        groupId,
        kind: "upsample",
        label: "upsample 2x2  ↑",
        size: [w * 0.85, 0.14, d * 0.85],
        accent,
        title: "Upsample  (2x2)",
        intuition:
            "Duplica la resolucion espacial: pasa de 7x7 a 14x14, de 14x14 a 28x28. Normalmente por interpolacion bilineal o transposed conv. Es el inverso conceptual del pooling.",
        mathLatex:
            "h'_{c,2i,2j} = h_{c,i,j},\\; \\text{o bien}\\; h'_{c,i,j} = \\text{interp}(h_{c,\\cdot,\\cdot})",
        opIndex,
    };
}

function concat(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_concat`,
        groupId,
        kind: "concat",
        label: "concat skip",
        size: [w * 0.9, 0.14, d * 0.9],
        accent: SKIP,
        title: "Concatenacion con skip connection",
        intuition:
            "Pegamos la salida del encoder del mismo nivel al canal del decoder. Asi el decoder ve DOS cosas: la feature comprimida que viene de abajo y el detalle fino que guardo el encoder. Es lo que hace que las U-Nets recuperen detalles nitidos.",
        mathLatex:
            "z = [\\,\\text{up}(h),\\; \\text{skip}_\\ell\\,] \\in \\mathbb{R}^{2C \\times H \\times W}",
        opIndex,
    };
}

function attention(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_attn`,
        groupId,
        kind: "attention",
        label: "self-attention",
        size: [w * 1.1, 0.18, d * 1.1],
        accent: PURPLE,
        title: "Self-Attention",
        intuition:
            "Cada una de las 49 posiciones (7x7) genera Query, Key y Value. Compara su Query con los Keys de TODAS las demas, pondera por similaridad con softmax y combina los Values. Resultado: conexiones globales imposibles de lograr con una conv 3x3.",
        detail:
            "Es la misma operacion que en los Transformers. En U-Nets solo se usa donde la resolucion es baja (7x7) porque su coste es O(N^2).",
        mathLatex:
            "\\text{Attn}(Q, K, V) = \\text{softmax}\\!\\left(\\frac{QK^\\top}{\\sqrt{d}}\\right) V",
        opIndex,
    };
}

function proj11(
    groupId: string,
    opIndex: number,
    accent: string,
    resPx: number,
    channels: number
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_proj`,
        groupId,
        kind: "proj",
        label: "conv 1x1",
        size: [w, 0.22, d * 0.6],
        accent,
        title: "Proyeccion  conv 1x1",
        intuition:
            "Una convolucion 1x1 mezcla canales sin mover informacion espacial. Aqui baja de 64 canales a 1: el ruido predicho por cada pixel.",
        mathLatex:
            "\\hat\\varepsilon_{1,i,j} = \\sum_{c} W_{c}\\, h_{c,i,j} + b",
        opIndex,
    };
}

function sinusoidal(groupId: string, opIndex: number): UnetOp {
    return {
        id: `${groupId}_sin`,
        groupId,
        kind: "sinusoidal",
        label: "sin/cos embed",
        size: [1.3, 0.2, 0.9],
        accent: YELLOW,
        title: "Sinusoidal embedding",
        intuition:
            "Convierte el escalar t en un vector de 128 dimensiones usando senos y cosenos a multiples frecuencias. Mismo truco que el positional encoding de los Transformers: tiempos distintos producen vectores distintos y la red los puede usar como contexto.",
        mathLatex:
            "\\phi(t)_{2k} = \\sin(\\omega_k t),\\; \\phi(t)_{2k+1} = \\cos(\\omega_k t),\\; \\omega_k = 10^{-4\\cdot 2k/d}",
        opIndex,
    };
}

function linear(groupId: string, opIndex: number, which: number): UnetOp {
    return {
        id: `${groupId}_lin${which}`,
        groupId,
        kind: "linear",
        label: `linear ${which}`,
        size: [1.1, 0.18, 0.8],
        accent: YELLOW,
        title: `Linear  ${which}`,
        intuition:
            "Capa totalmente conectada. Multiplica el vector entrante por una matriz aprendida + bias. Es el clasico Wx + b.",
        mathLatex: "y = W x + b,\\quad W \\in \\mathbb{R}^{d_{out} \\times d_{in}}",
        opIndex,
    };
}

function tensorTile(
    groupId: string,
    label: string,
    resPx: number,
    channels: number,
    accent: string,
    title: string,
    intuition: string,
    mathLatex: string
): UnetOp {
    const [w, d] = levelFootprint(resPx, channels);
    return {
        id: `${groupId}_tensor`,
        groupId,
        kind: "tensor",
        label,
        size: [w, 0.22, d],
        accent,
        title,
        intuition,
        mathLatex,
        opIndex: 0,
    };
}

/* --- build blocks ---------------------------------------------------- */

/** Build an encoder block: conv -> gn -> silu -> +t -> conv -> gn -> silu -> pool */
function buildEncoder(
    id: string,
    level: number,
    position: [number, number, number],
    resPx: number,
    channels: number
): UnetBlock {
    const ops: UnetOp[] = [];
    let i = 0;
    ops.push(conv3x3(id, i++, BLUE, resPx, channels, 1));
    ops.push(groupNorm(id, i++, BLUE, resPx, channels, 1));
    ops.push(silu(id, i++, BLUE, resPx, channels, 1));
    ops.push(tInject(id, i++, BLUE, resPx, channels));
    ops.push(conv3x3(id, i++, BLUE, resPx, channels, 2));
    ops.push(groupNorm(id, i++, BLUE, resPx, channels, 2));
    ops.push(silu(id, i++, BLUE, resPx, channels, 2));
    ops.push(pool(id, i++, BLUE, resPx, channels));
    return {
        id,
        kind: "down",
        label: `Enc  ${resPx}x${resPx}  ${channels}ch`,
        position,
        resolution: `${resPx}x${resPx}`,
        channels,
        accent: BLUE,
        level,
        ops,
    };
}

/** Build a decoder block: upsample -> concat -> conv -> gn -> silu -> +t -> conv -> gn -> silu */
function buildDecoder(
    id: string,
    level: number,
    position: [number, number, number],
    resPx: number,
    channels: number
): UnetBlock {
    const ops: UnetOp[] = [];
    let i = 0;
    ops.push(upsample(id, i++, RED, resPx, channels));
    ops.push(concat(id, i++, RED, resPx, channels));
    ops.push(conv3x3(id, i++, RED, resPx, channels, 1));
    ops.push(groupNorm(id, i++, RED, resPx, channels, 1));
    ops.push(silu(id, i++, RED, resPx, channels, 1));
    ops.push(tInject(id, i++, RED, resPx, channels));
    ops.push(conv3x3(id, i++, RED, resPx, channels, 2));
    ops.push(groupNorm(id, i++, RED, resPx, channels, 2));
    ops.push(silu(id, i++, RED, resPx, channels, 2));
    return {
        id,
        kind: "up",
        label: `Dec  ${resPx}x${resPx}  ${channels}ch`,
        position,
        resolution: `${resPx}x${resPx}`,
        channels,
        accent: RED,
        level,
        ops,
    };
}

function buildBottleneck(position: [number, number, number]): UnetBlock {
    const id = "bottleneck";
    const ops: UnetOp[] = [];
    let i = 0;
    ops.push(conv3x3(id, i++, PURPLE, 7, 256, 1));
    ops.push(groupNorm(id, i++, PURPLE, 7, 256, 1));
    ops.push(silu(id, i++, PURPLE, 7, 256, 1));
    ops.push(attention(id, i++, PURPLE, 7, 256));
    ops.push(conv3x3(id, i++, PURPLE, 7, 256, 2));
    ops.push(groupNorm(id, i++, PURPLE, 7, 256, 2));
    ops.push(silu(id, i++, PURPLE, 7, 256, 2));
    return {
        id,
        kind: "bottleneck",
        label: "Bottleneck  7x7  256ch",
        position,
        resolution: "7x7",
        channels: 256,
        accent: PURPLE,
        level: 3,
        ops,
    };
}

function buildTime(position: [number, number, number]): UnetBlock {
    const id = "time";
    const ops: UnetOp[] = [sinusoidal(id, 0), linear(id, 1, 1), silu(id, 2, YELLOW, 28, 128, 1), linear(id, 3, 2)];
    // Recolour the SiLU for the time MLP.
    ops[2] = { ...ops[2], accent: YELLOW };
    return {
        id,
        kind: "time",
        label: "Time embedding MLP",
        position,
        resolution: "scalar -> 128",
        channels: 128,
        accent: YELLOW,
        level: -1,
        ops,
    };
}

function buildInput(position: [number, number, number]): UnetBlock {
    const id = "input";
    const ops: UnetOp[] = [
        tensorTile(
            id,
            "x_t",
            28,
            1,
            NEUTRAL,
            "Entrada  x_t",
            "La imagen ruidosa a 28x28, 1 canal. El primer conv 3x3 lo transformara a 64 canales dentro de Enc 1.",
            "x_t \\in \\mathbb{R}^{1 \\times 28 \\times 28}"
        ),
    ];
    return {
        id,
        kind: "input",
        label: "x_t  28x28  1ch",
        position,
        resolution: "28x28",
        channels: 1,
        accent: NEUTRAL,
        level: 0,
        ops,
    };
}

function buildOutput(position: [number, number, number]): UnetBlock {
    const id = "output";
    const ops: UnetOp[] = [proj11(id, 0, GREEN, 28, 64)];
    return {
        id,
        kind: "output",
        label: "eps_hat  28x28  1ch",
        position,
        resolution: "28x28",
        channels: 1,
        accent: GREEN,
        level: 0,
        ops,
    };
}

/* ------------------------------------------------------------------ */

export const UNET_BLOCKS: UnetBlock[] = [
    buildInput([-9, 4, 0]),
    buildOutput([9, 4, 0]),
    buildTime([-9, -0.3, 2.8]),
    buildEncoder("enc1", 0, [-5, 2.5, 0], 28, 64),
    buildEncoder("enc2", 1, [-5, -0.5, 0], 14, 128),
    buildEncoder("enc3", 2, [-5, -3.5, 0], 7, 256),
    buildBottleneck([0, -5.5, 0]),
    buildDecoder("dec3", 2, [5, -3.5, 0], 7, 256),
    buildDecoder("dec2", 1, [5, -0.5, 0], 14, 128),
    buildDecoder("dec1", 0, [5, 2.5, 0], 28, 64),
];

/** Edges describing the main data flow (encoder -> bottleneck -> decoder). */
export const UNET_FLOW: Array<[string, string]> = [
    ["input", "enc1"],
    ["enc1", "enc2"],
    ["enc2", "enc3"],
    ["enc3", "bottleneck"],
    ["bottleneck", "dec3"],
    ["dec3", "dec2"],
    ["dec2", "dec1"],
    ["dec1", "output"],
];

/** Skip connections (horizontal crosses of the U). */
export const UNET_SKIPS: Array<[string, string]> = [
    ["enc1", "dec1"],
    ["enc2", "dec2"],
    ["enc3", "dec3"],
];

/** Time embedding broadcasts to every down/up/bottleneck block. */
export const TIME_FANOUT: string[] = [
    "enc1",
    "enc2",
    "enc3",
    "bottleneck",
    "dec3",
    "dec2",
    "dec1",
];

/* ------------------------------------------------------------------ */
/* Fast lookup helpers used by the scene & info panel.                 */
/* ------------------------------------------------------------------ */

export const UNET_OPS_BY_ID = new Map<string, UnetOp>();
for (const b of UNET_BLOCKS) {
    for (const op of b.ops) UNET_OPS_BY_ID.set(op.id, op);
}
export const UNET_BLOCKS_BY_ID = new Map<string, UnetBlock>(
    UNET_BLOCKS.map((b) => [b.id, b])
);
