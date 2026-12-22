import { FiveFiles } from "@/components/home/five-files";
import { Hero } from "@/components/home/hero";
import { StainGuide } from "@/components/home/stain-guide";
import { Unfolded } from "@/components/home/unfolded";
import { MarkShapes } from "@/components/marks";
import { siteConfig } from "@/lib/site";
import "@/styles/home.css";
import "@/styles/profile.css";
import "@/styles/small-cloth.css";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  url: siteConfig.url,
  description: siteConfig.description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <MarkShapes />
      <Hero />
      <StainGuide />
      <Unfolded />
      <FiveFiles />
    </>
  );
}
