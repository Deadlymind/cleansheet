import type { Metadata } from "next";
import Link from "next/link";
import { CareSymbol } from "@/components/symbols";
import { faqs } from "@/lib/faq";
import "@/styles/text.css";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers about CleanSheet, the free in-browser CSV and Excel cleaner: privacy, file formats, size limits, phone number cleaning, leading zeros, undo and exports.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <div className="sheet">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h1>Frequently asked questions</h1>
      <div className="linen">
        {faqs.map(({ q, a, symbol, off }) => (
          <section key={q} className="linen-row">
            <CareSymbol name={symbol} off={off} size={44} />
            <h2>{q}</h2>
            <p>{a}</p>
          </section>
        ))}
      </div>
      <div className="linen-after">
        <p>The fastest way to find out is to try it with sample data.</p>
        <Link className="btn btn-main" href="/editor/">
          Open the editor
        </Link>
      </div>
    </div>
  );
}
