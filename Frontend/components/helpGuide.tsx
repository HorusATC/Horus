"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/languageSwitcher";
import { useLocale } from "@/context/localeContext";
import {
  HELP_SECTIONS,
  helpScreenshotCssDimensions,
  resolveHelpScreenshotSrc,
} from "@/utility/i18n";

export function HelpGuide() {
  const { locale, t } = useLocale();

  return (
    <div className="min-h-screen bg-atc-bg text-atc-text">
      <div className="max-w-3xl mx-auto px-6 py-10 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-mono text-atc-accent hover:text-atc-accent-hover transition-colors"
          >
            {t("help.back")}
          </Link>
          <LanguageSwitcher />
        </div>

        <header className="space-y-3">
          <h1 className="font-mono text-3xl font-bold tracking-wider">
            {t("help.title")}
          </h1>
        </header>

        <nav aria-label={t("help.toc")} className="space-y-2">
          <h2 className="font-mono text-sm tracking-wider text-atc-text-muted">
            {t("help.toc")}
          </h2>
          <ol className="list-decimal list-inside space-y-1 text-sm font-mono">
            {HELP_SECTIONS.map((section) => {
              const id = t(section.idKey);
              return (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="text-atc-accent hover:text-atc-accent-hover transition-colors"
                  >
                    {t(section.titleKey)}
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="space-y-12">
          {HELP_SECTIONS.map((section) => {
            const id = t(section.idKey);
            return (
              <section key={id} id={id} className="scroll-mt-8 space-y-4">
                <h2 className="font-mono text-xl font-bold tracking-wider border-b border-atc-border pb-2">
                  {t(section.titleKey)}
                </h2>
                {section.blocks.map((block, index) => {
                  if (block.kind === "paragraph") {
                    return (
                      <p
                        key={`${id}-p-${index}`}
                        className="text-sm leading-relaxed text-atc-text-muted"
                      >
                        {t(block.textKey)}
                      </p>
                    );
                  }
                  if (block.kind === "link") {
                    return (
                      <p
                        key={`${id}-a-${index}`}
                        className="text-sm leading-relaxed"
                      >
                        <a
                          href={block.href}
                          className="text-atc-accent hover:text-atc-accent-hover transition-colors"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {t(block.textKey)}
                        </a>
                      </p>
                    );
                  }
                  if (block.kind === "screenshot") {
                    const src = resolveHelpScreenshotSrc(
                      block.shot.src,
                      locale
                    );
                    const { cssWidth, cssHeight } = helpScreenshotCssDimensions(
                      block.shot.src,
                      locale
                    );
                    return (
                      <figure
                        key={`${id}-img-${index}`}
                        className="space-y-2"
                        data-testid={`help-screenshot-${id}`}
                      >
                        <Image
                          src={src}
                          alt={t(block.shot.altKey)}
                          width={cssWidth}
                          height={cssHeight}
                          className="mx-auto h-auto max-w-full border border-atc-border"
                          style={{
                            maxWidth: `min(100%, ${cssWidth}px)`,
                          }}
                          sizes={`${cssWidth}px`}
                        />
                      </figure>
                    );
                  }
                  return (
                    <ul
                      key={`${id}-ul-${index}`}
                      className="list-disc list-inside space-y-2 text-sm leading-relaxed text-atc-text-muted"
                    >
                      {block.itemKeys.map((itemKey) => (
                        <li key={itemKey}>{t(itemKey)}</li>
                      ))}
                    </ul>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
