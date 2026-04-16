# Diffusion Overview

Demo interactiva en el navegador de un modelo de difusion (DDPM) hecha para
la asociacion [**GDG on Campus UAM**](https://gdguam.es). Genera digitos
MNIST desde ruido puro y muestra en 3D toda la arquitectura: el modelo de
difusion completo (forward + reverse + schedule + U-Net) y la U-Net por
dentro, bloque a bloque.

La intencion del proyecto es abrir los ojos a estudiantes que quieren
entender como funciona un modelo generativo, sin magia ni "cajas negras".

## Secciones

| Ruta          | Que hay ahi                                                                 |
| ------------- | --------------------------------------------------------------------------- |
| `/`           | Demo en vivo: 9 dígitos MNIST generándose en paralelo desde ruido.          |
| `/diffusion`  | Plano 3D del **modelo de difusion**: forward, reverse, schedule, loop T=50. |
| `/unet`       | Plano 3D interno de la **U-Net**: conv, GroupNorm, SiLU, pool, attention.   |

Cada pieza es clicable y muestra:
- una **intuicion** en lenguaje plano,
- una analogia concreta cuando aporta,
- la **formula real** tipografiada con LaTeX (KaTeX).

## Fidelidad matematica

La demo de la home usa un **sampler DDPM Bayesiano no-parametrico**:
calcula la posterior analitica `p(x_0 | x_t)` sobre el dataset MNIST
cargado en el navegador, que es exactamente el limite al que una U-Net
perfectamente entrenada sobre la misma distribucion converge. No se
entrena ninguna red — la dinamica estocastica, el schedule coseno de ruido
y la formula de muestreo son las del paper **Ho et al. (2020)**.

## Stack

- Next.js 16 + React + TypeScript + Tailwind v4
- shadcn-style UI + Framer Motion para animaciones
- Three.js + react-three-fiber + drei para las maquetas 3D
- react-katex + KaTeX para renderizar las formulas
- 100 % client-side: cero backend, cero GPU, desplegable en cualquier
  hosting estatico

## Correr en local

```bash
# 1. dependencias
npm install

# 2. dataset MNIST (genera public/mnist-subset.bin, ~460 KB)
node scripts/build-mnist.mjs

# 3. dev server
npm run dev
# -> http://localhost:3000
```

## Deploy

El repo esta pensado para Vercel:

1. Importa el repo en Vercel.
2. Framework: **Next.js** (autodetectado).
3. Build command: `npm run build`.
4. Output: `.next`.
5. `public/mnist-subset.bin` tiene que estar comiteado (ya lo esta en el
   repo). Si no, corre `node scripts/build-mnist.mjs` antes.

## Licencia

Proyecto educativo libre. El logo de GDG on Campus pertenece a Google.

---

[GDG on Campus UAM](https://gdguam.es) · Universidad Autonoma de Madrid
