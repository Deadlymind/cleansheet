import Link from "next/link";
import { CareSymbol } from "@/components/symbols";
import { siteConfig } from "@/lib/site";

/** The care label of the whole site. */
export function Footer() {
  return (
    <footer className="foot">
      <div className="foot-in">
        <p className="foot-promise">Free, private, and processed entirely in your browser.</p>
        <ul className="foot-care">
          <li>
            <CareSymbol name="cloud" off size={46} />
            <span>No uploads</span>
          </li>
          <li>
            <CareSymbol name="account" off size={46} />
            <span>No account</span>
          </li>
          <li>
            <CareSymbol name="letters" off size={46} />
            <span>Original untouched</span>
          </li>
        </ul>
        <nav className="foot-links" aria-label="Footer">
          <Link href="/privacy/">Privacy</Link>
          <Link href="/faq/">FAQ</Link>
          <a href={siteConfig.source}>Source on GitHub</a>
          <a href={siteConfig.loadout}>More free tools</a>
        </nav>
      </div>
    </footer>
  );
}
