import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("cleansheet", { description: siteConfig.description, themeColor: "#dceffd", backgroundColor: "#dceffd" });
}
