import type { MetadataRoute } from "next";
import { SITE } from "@/lib/marca";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: ["/painel", "/admin", "/api"] }, sitemap: `${SITE}/sitemap.xml` };
}
