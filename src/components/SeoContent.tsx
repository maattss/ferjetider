import type { JSX } from "react";
import { AUTHOR, linkSamband, type SeoPage } from "@/lib/seo";

/** The page's descriptive text; mirrors `renderSeoContentHtml`. */
export function SeoContent({ page }: { page: SeoPage }): JSX.Element {
  return (
    <section className="about">
      {page.sections.map((section) => (
        <div key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>
              {linkSamband(paragraph, page).map(({ text, path }) =>
                path ? (
                  <a key={text} href={path}>
                    {text}
                  </a>
                ) : (
                  text
                ),
              )}
            </p>
          ))}
        </div>
      ))}
      <p className="credit">
        Laget av{" "}
        <a href={AUTHOR.url} rel="author">
          {AUTHOR.name}
        </a>
      </p>
    </section>
  );
}
