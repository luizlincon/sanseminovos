import type { MetadataRoute } from "next";
import { MARCA } from "@/lib/marca";
export default function manifest(): MetadataRoute.Manifest {
  return { name: MARCA, short_name: MARCA, start_url: "/", display: "standalone", background_color: "#f5f5f7", theme_color: "#ffffff", icons: [] };
}
