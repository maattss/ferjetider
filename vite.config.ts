import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import {
  SEO_PAGES,
  buildRobotsTxt,
  buildSitemapXml,
  prerenderPage,
} from "./src/lib/seo";
import { buildServiceWorker } from "./src/lib/serviceWorker";

/**
 * Writes one HTML file per indexable page, with its own metadata and text
 * already in place, plus robots.txt and sitemap.xml. Crawlers get real content
 * without running the app.
 */
function seoPages(): Plugin {
  return {
    name: "ferjetider-seo-pages",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset" || typeof index.source !== "string") {
        throw new Error("seo-pages: built index.html not found");
      }
      const template = index.source;

      for (const page of SEO_PAGES) {
        const html = prerenderPage(template, page);
        if (page.path === "/") {
          index.source = html;
        } else {
          this.emitFile({
            type: "asset",
            fileName: `${page.path.slice(1)}/index.html`,
            source: html,
          });
        }
      }

      const buildDate = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: buildSitemapXml(buildDate) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: buildRobotsTxt() });
    },
  };
}

/** Public files the app does not need to open: link previews and crawler text. */
const NOT_PRECACHED = /^(og-image\.|llms\.txt$)/;

/** Emits /sw.js with every file the app needs to open offline. */
function offlineSupport(): Plugin {
  return {
    name: "ferjetider-offline",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const built = Object.values(bundle)
        .filter((file) => /\.(html|js|css|woff2)$/.test(file.fileName))
        .map((file) => ({
          // Pages are stored under the address they are opened at.
          url: `/${file.fileName.replace(/(^|\/)index\.html$/, "")}`,
          content: file.type === "chunk" ? file.code : file.source,
        }));
      const publicDir = path.resolve(__dirname, "public");
      const publicFiles = readdirSync(publicDir)
        .filter((name) => !name.startsWith(".") && !NOT_PRECACHED.test(name))
        .map((name) => ({ url: `/${name}`, content: readFileSync(path.join(publicDir, name)) }));

      const source = readFileSync(path.resolve(__dirname, "src/service-worker.js"), "utf8");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: buildServiceWorker(source, [...built, ...publicFiles]),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), seoPages(), offlineSupport()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./vitest.setup.ts",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: {
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}", "api/**/*.ts"],
    },
  },
});
