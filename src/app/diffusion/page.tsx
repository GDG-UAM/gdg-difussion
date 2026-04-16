import type { Metadata } from "next";
import { DiffusionPlayground } from "@/components/diffusion/DiffusionPlayground";

export const metadata: Metadata = {
    title: "Diffusion Model  |  GDG UAM",
    description:
        "Plano 3D interactivo del modelo de difusion: forward, reverse, loop, U-Net, schedule y time embedding.",
};

export default function DiffusionPage() {
    return <DiffusionPlayground />;
}
