import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UNIMALIA",
    short_name: "UNIMALIA",
    description: "Un ecosistema digitale per proteggere la vita dell’animale.",
    id: "/",
    start_url: "/",
    scope: "/",
    lang: "it",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}