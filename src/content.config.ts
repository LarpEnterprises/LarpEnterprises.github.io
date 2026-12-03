import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Devlog posts: Markdown files in src/content/devlog/. Files starting with "_" are ignored.
const devlog = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/devlog" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    author: z.string(),
    project: z.string().optional(),
  }),
});

export const collections = { devlog };
