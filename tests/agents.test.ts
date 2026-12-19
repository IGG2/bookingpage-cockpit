import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(__dirname, "../.claude/agents");
const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
const KNOWN_TOOLS = new Set(["Read", "Grep", "Glob", "Edit", "Write", "Bash", "WebFetch", "WebSearch"]);
const COLORS = new Set(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]);

function frontmatter(text: string): Record<string, string> {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) throw new Error("geen frontmatter");
  return Object.fromEntries(
    m[1].split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
}

describe("agent-team", () => {
  it("bevat de zes specialisten", () => {
    expect(files.sort()).toEqual([
      "devops-engineer.md", "frontend-ux-specialist.md", "qa-engineer.md",
      "security-engineer.md", "software-engineer.md", "technical-writer.md",
    ]);
  });

  for (const file of files) {
    it(`${file} heeft geldige frontmatter`, () => {
      const text = readFileSync(path.join(dir, file), "utf8");
      const fm = frontmatter(text);
      expect(fm.name).toBe(file.replace(/\.md$/, ""));
      expect(fm.description.length).toBeGreaterThan(40);
      for (const tool of fm.tools.split(",").map((t) => t.trim())) expect(KNOWN_TOOLS.has(tool)).toBe(true);
      expect(COLORS.has(fm.color)).toBe(true);
      expect(text).toContain("AGENTS.md");
    });
  }

  it("security-engineer kan geen code wijzigen", () => {
    const fm = frontmatter(readFileSync(path.join(dir, "security-engineer.md"), "utf8"));
    expect(fm.tools).not.toMatch(/Edit|Write/);
  });
});
