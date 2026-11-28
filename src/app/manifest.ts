import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EVGO Bus",
    short_name: "EVGO Bus",
    description: "Electric bus tickets. Electric travel, end to end.",
    start_url: "/",
    display: "standalone",
    background_color: "#0670b4",
    theme_color: "#0670b4",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
