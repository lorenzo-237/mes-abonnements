import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mes abonnements",
    short_name: "Abonnements",
    description: "Suivi de mes abonnements, cartes et jeux",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#5b45e0",
    theme_color: "#f6f6f9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android : fond violet bord à bord, sans le carré blanc autour
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
