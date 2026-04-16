import type { Metadata } from "next";
import { UnetPlayground } from "@/components/unet/UnetPlayground";

export const metadata: Metadata = {
    title: "U-Net Playground  |  GDG UAM",
    description:
        "Explora en 3D la arquitectura de la U-Net que vive dentro de un modelo de difusion.",
};

export default function UnetPage() {
    return <UnetPlayground />;
}
