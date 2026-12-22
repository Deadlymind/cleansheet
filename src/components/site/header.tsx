"use client";
import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { LoadoutButton } from "@/kit";
import { pages } from "@/lib/site";
import { ThemeButton } from "./theme-button";

export function Header() {
  const path = usePathname();
  const menu = useRef<HTMLElement>(null);
  return (
    <header className="top">
      <a className="skip" href="#content">
        Skip to the content
      </a>
      <Link href="/" className="brand" aria-label="CleanSheet home">
        <img src="/icon.svg" alt="" width={36} height={36} />
        <span translate="no">CleanSheet</span>
      </Link>
      <nav ref={menu} id="pages" popover="auto" className="top-pages" aria-label="Main">
        {pages.map(({ href, title }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onClick={() => menu.current?.matches(":popover-open") && menu.current.hidePopover()}>
            {title}
          </Link>
        ))}
      </nav>
      <div className="top-tools">
        <button type="button" className="icon-button top-menu" popoverTarget="pages" aria-label="Open menu" title="Menu">
          <Menu size={22} aria-hidden="true" />
        </button>
        <LanguageMenu />
        <ThemeButton />
        <LoadoutButton />
      </div>
    </header>
  );
}
