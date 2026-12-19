import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(__dirname, "../.claude/agents");
const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
const KNOWN_TOOLS = new Set(["Read", "Grep", "Glob", "Edit", "Write", "Bash", "WebFetch", "WebSearch"]);
const COLORS = new Set(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]);

/** Leest platte `sleutel: waarde`-regels; CRLF wordt genormaliseerd, inspringende vervolgregels horen bij de vorige sleutel. */
export function frontmatter(raw: string): Record<string, string> {
  const text = raw.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!m) throw new Error("geen frontmatter");
  const out: Record<string, string> = {};
  let key: string | null = null;
  for (const line of m[1].split("\n")) {
    if (/^\s/.test(line) && key) {
      out[key] = `${out[key]} ${line.trim()}`.trim();
      continue;
    }
    const i = line.indexOf(":");
    if (i <= 0) continue;
    key = line.slice(0, i).trim();
    const value = line.slice(i + 1).trim();
    out[key] = value === ">" || value === "|" ? "" : value;
  }
  return out;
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

  it("frontmatter verdraagt CRLF, geen slotregel en gevouwen waarden", () => {
    expect(frontmatter("---\r\nname: a\r\ncolor: red\r\n---")).toEqual({ name: "a", color: "red" });
    expect(frontmatter("---\nname: a\ndescription: >\n  regel een\n  regel twee\n---\n").description).toBe("regel een regel twee");
  });

  it("security-engineer heeft geen Edit- of Write-tools", () => {
    const fm = frontmatter(readFileSync(path.join(dir, "security-engineer.md"), "utf8"));
    expect(fm.tools).not.toMatch(/Edit|Write/);
  });
});
