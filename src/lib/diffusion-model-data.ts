/**
 * Catalogue of every clickable part of the diffusion-model maquette.
 *
 * Each entry is keyed by a stable id used by the scene to register click
 * handlers, and carries:
 *   - intuition: one short paragraph in plain language, no math
 *   - mathLatex: the math-savvy one-liner, rendered via KaTeX
 *   - (optional) detail: a second paragraph with a concrete analogy
 *
 * The scene module decides where each part is laid out in 3D.
 */

export interface DiffusionPart {
    id: string;
    label: string;
    title: string;
    intuition: string;
    detail?: string;
    mathLatex: string;
    accent: string;
}

const BLUE = "#7fa8ff";
const RED = "#ff6b6b";
const YELLOW = "#ffd166";
const GREEN = "#6be09b";
const PURPLE = "#b79dff";

export const DIFFUSION_PARTS: Record<string, DiffusionPart> = {
    /* ---------- samples x_t (forward / reverse) ---------- */
    x0_forward: {
        id: "x0_forward",
        label: "x_0",
        title: "Imagen limpia  x_0",
        intuition:
            "El punto de partida del proceso forward: una imagen real de tu dataset, sin ruido. El modelo nunca la genera aqui, solo la usa como ejemplo para aprender a distinguir imagen de ruido.",
        mathLatex: "x_0 \\sim p_{\\text{data}}",
        accent: GREEN,
    },
    xmid_forward: {
        id: "xmid_forward",
        label: "x_{t}",
        title: "Imagen parcialmente ruidosa  x_t",
        intuition:
            "Resultado de aplicar ruido gaussiano a x_0 durante t pasos. No hace falta iterar t veces: se calcula de golpe mezclando la imagen con un ruido unico eps. Cuanto mayor es t, mas domina el ruido.",
        detail:
            "Como superponer una foto nitida sobre television de estatica con opacidades que dependen de t.",
        mathLatex:
            "x_t = \\sqrt{\\bar\\alpha_t}\\, x_0 + \\sqrt{1-\\bar\\alpha_t}\\, \\varepsilon, \\quad \\varepsilon \\sim \\mathcal{N}(0, I)",
        accent: YELLOW,
    },
    xT_forward: {
        id: "xT_forward",
        label: "x_T",
        title: "Ruido casi puro  x_T",
        intuition:
            "Despues de T pasos de ruido, la informacion original esta practicamente destruida. La distribucion de x_T es indistinguible de una Gaussiana estandar; sobre eso construiremos la generacion.",
        mathLatex:
            "q(x_T \\mid x_0) \\approx \\mathcal{N}(0, I)",
        accent: RED,
    },

    xT_reverse: {
        id: "xT_reverse",
        label: "x_T",
        title: "Semilla de generacion",
        intuition:
            "La generacion arranca desde una muestra de ruido gaussiano totalmente aleatoria. Cambiando esta semilla obtienes imagenes distintas: por eso el modelo genera variedad.",
        mathLatex: "x_T \\sim \\mathcal{N}(0, I)",
        accent: BLUE,
    },
    xmid_reverse: {
        id: "xmid_reverse",
        label: "x_t",
        title: "Estado intermedio del denoising",
        intuition:
            "En el paso t del proceso inverso, el modelo ha quitado parte del ruido pero no todo. Cada paso consulta al U-Net para estimar cuanto ruido queda y lo retira poco a poco.",
        detail:
            "Como un negativo revelandose en el cuarto oscuro: ves la silueta antes que el detalle.",
        mathLatex:
            "x_{t-1} = \\mu_\\theta(x_t, t) + \\sigma_t\\, z, \\quad z \\sim \\mathcal{N}(0, I)",
        accent: YELLOW,
    },
    x0_reverse: {
        id: "x0_reverse",
        label: "x_0",
        title: "Imagen generada",
        intuition:
            "Tras T iteraciones del bucle de sampling, lo que empezo siendo ruido puro se ha convertido en una imagen nueva, coherente y realista. Nada de esto esta copiado literalmente del dataset.",
        mathLatex: "\\hat x_0 = \\text{sample}(x_T, \\theta)",
        accent: GREEN,
    },

    /* ---------- arrows forward / reverse ---------- */
    forward_arrow: {
        id: "forward_arrow",
        label: "q",
        title: "Paso forward  q(x_t \\mid x_{t-1})",
        intuition:
            "Un paso de ruido: coge la imagen y le anade un poquito mas de ruido segun la receta del schedule. Este proceso es FIJO, no se entrena. Igual para todos los modelos.",
        mathLatex:
            "q(x_t \\mid x_{t-1}) = \\mathcal{N}\\!\\left(\\sqrt{1-\\beta_t}\\, x_{t-1}, \\; \\beta_t\\, I\\right)",
        accent: YELLOW,
    },
    reverse_arrow: {
        id: "reverse_arrow",
        label: "p_theta",
        title: "Paso reverse  p_theta(x_{t-1} \\mid x_t)",
        intuition:
            "La red intenta deshacer lo que hizo el paso forward. Para ello predice el ruido y lo resta a x_t. Se repite T veces: primero pasos agresivos, luego mas finos a medida que la imagen va apareciendo.",
        detail:
            "Lo que entrenamos es precisamente esto: a predecir epsilon bien, paso a paso.",
        mathLatex:
            "p_\\theta(x_{t-1}\\mid x_t) = \\mathcal{N}\\!\\left(\\mu_\\theta(x_t,t),\\, \\Sigma_\\theta(x_t,t)\\right)",
        accent: BLUE,
    },

    /* ---------- U-Net ---------- */
    unet: {
        id: "unet",
        label: "U-Net  epsilon_theta",
        title: "U-Net  (red neuronal)",
        intuition:
            "La unica pieza que se entrena. Dado un x_t y un t, devuelve que ruido cree que hay dentro. Aprende comprimiendo la imagen (encoder) y expandiendola (decoder), con skip connections que conservan el detalle.",
        detail:
            "Haz click para abrir la maqueta interna: veras los bloques convolucionales, el bottleneck con atencion y las skip connections.",
        mathLatex:
            "\\hat\\varepsilon = \\varepsilon_\\theta(x_t, t)",
        accent: PURPLE,
    },

    /* ---------- time embedding ---------- */
    time_embed: {
        id: "time_embed",
        label: "t-embed",
        title: "Time embedding",
        intuition:
            "t es solo un numero (0, 1, ..., T). Para que la red pueda usarlo como 'contexto' se transforma en un vector de 128 dimensiones con senos y cosenos a distintas frecuencias. Se suma en cada bloque de la U-Net.",
        mathLatex:
            "t_{\\text{emb}} = \\text{MLP}\\!\\left(\\big[\\sin(\\omega_k t),\\, \\cos(\\omega_k t)\\big]_k\\right), \\; \\omega_k = 10^{-4\\cdot 2k/d}",
        accent: YELLOW,
    },

    /* ---------- schedule ---------- */
    schedule: {
        id: "schedule",
        label: "beta_t",
        title: "Schedule de ruido",
        intuition:
            "Es la 'agenda' que dice cuanto ruido anadir en cada paso. Al principio se anade muy poco; cerca del final, mucho. La version coseno de Nichol & Dhariwal evita que se sature demasiado rapido.",
        mathLatex:
            "\\bar\\alpha_t = \\frac{\\cos^2\\!\\left(\\tfrac{t/T + s}{1+s}\\cdot\\tfrac{\\pi}{2}\\right)}{\\cos^2\\!\\left(\\tfrac{s}{1+s}\\cdot\\tfrac{\\pi}{2}\\right)},\\quad \\beta_t = 1 - \\frac{\\bar\\alpha_t}{\\bar\\alpha_{t-1}}",
        accent: RED,
    },

    /* ---------- noise source ---------- */
    noise: {
        id: "noise",
        label: "N(0, I)",
        title: "Fuente de ruido",
        intuition:
            "De aqui sale tanto el epsilon del forward (durante entrenamiento) como el z que se suma en cada paso del reverse para que el muestreo sea estocastico y cada corrida genere algo distinto.",
        mathLatex: "\\varepsilon,\\, z \\sim \\mathcal{N}(0, I)",
        accent: BLUE,
    },

    /* ---------- loop ---------- */
    loop: {
        id: "loop",
        label: "loop T veces",
        title: "Bucle de sampling",
        intuition:
            "La red se llama T veces (normalmente 50 o 1000). Cada pasada mejora la imagen un poco. Este bucle es lo que hace que los modelos de difusion sean caros: lenta en sampling, aunque rapido entrenar.",
        detail:
            "Samplers como DDIM o DPM-Solver permiten saltar pasos y reducir T sin perder calidad.",
        mathLatex:
            "\\text{for } t = T, T-1, \\ldots, 1: \\; x_{t-1} = \\text{step}_\\theta(x_t, t)",
        accent: PURPLE,
    },
};
