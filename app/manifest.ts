import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DawaBol — Voice First Health Helper",
    short_name: "DawaBol",
    description: "Bolkar poochho, dawa samjho. Voice-first health helper.",
    start_url: "/",
    display: "standalone",
    theme_color: "#1e1b4b",
    background_color: "#fff8ee",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
