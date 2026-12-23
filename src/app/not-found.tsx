import Link from "next/link";
import { Peg } from "@/components/line-parts";
import { DesignSwitch } from "@/design/DesignSwitch";
import { siteConfig } from "@/lib/site";
import { LanguageMenu } from "./language";
import "@/styles/lost.css";

export const metadata = {
  title: { absolute: `Page not found · ${siteConfig.name}` },
  robots: { index: false },
};

/** An empty line with its pegs, and the sheet on its way over the roofs. */
export default function NotFound() {
  return (
    <main id="content" className="lost">
      <div className="lost-line" aria-hidden="true">
        <span className="rope" />
        <Peg className="peg lost-peg" />
        <Peg className="peg lost-peg" />
        <svg className="lost-sheet" viewBox="0 0 420 300" focusable="false">
          <path className="lost-shadow" d="M38 88C96 40 148 118 214 78S318 26 386 62c-14 52 6 104-16 158-62-30-110 34-176 26S88 214 24 258c16-58-6-112 14-170Z" />
          <path className="lost-cloth" d="M24 74C82 26 134 104 200 64S304 12 372 48c-14 52 6 104-16 158-62-30-110 34-176 26S74 200 10 244c16-58-6-112 14-170Z" />
          <path className="lost-thread" d="M21 104c60-46 110 30 176-10s106-52 173-16M20 136c60-46 110 30 174-8s108-50 173-17M20 168c58-44 110 26 170-8s110-48 173-16M17 200c58-44 108 22 166-6s112-46 175-14" />
          <path className="lost-thread" d="M112 70c-12 50 2 98-10 148M200 64c-12 54 2 112-14 168M288 26c-12 54 6 108-10 170" />
          <path className="lost-hem" d="M13 226c60-46 106 14 164-5s116-42 180-15" />
        </svg>
      </div>
      <h1>This sheet blew off the line</h1>
      <p>The link may be broken, or the page may have moved.</p>
      <div className="lost-ways">
        <Link className="btn btn-main" href="/">
          Home
        </Link>
        <Link className="btn" href="/editor/">
          Open the editor
        </Link>
      </div>
      <div className="ld-missing">
        <DesignSwitch here="new" />
        <LanguageMenu />
      </div>
    </main>
  );
}
