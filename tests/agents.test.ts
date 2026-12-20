import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(__dirname, "../.claude/agents");
const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
const STATIC_TOOLS = ["Read", "Grep", "Glob"];
const WRITER_TOOLS = [...STATIC_TOOLS, "Edit", "Write"];
const BUILDER_TOOLS = [...WRITER_TOOLS, "Bash"];
const ROLE_TOOLS: Record<string, string[]> = {
  "bookingpage-reviewer": STATIC_TOOLS,
  "security-engineer": STATIC_TOOLS,
  "devops-engineer": STATIC_TOOLS,
  "technical-writer": WRITER_TOOLS,
  "software-engineer": BUILDER_TOOLS,
  "frontend-ux-specialist": BUILDER_TOOLS,
  "qa-engineer": BUILDER_TOOLS,
};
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
  it("bevat zes specialisten en de onafhankelijke reviewer", () => {
    expect(files.sort()).toEqual([
      "bookingpage-reviewer.md", "devops-engineer.md", "frontend-ux-specialist.md", "qa-engineer.md",
      "security-engineer.md", "software-engineer.md", "technical-writer.md",
    ]);
  });

  for (const file of files) {
    it(`${file} heeft geldige frontmatter`, () => {
      const text = readFileSync(path.join(dir, file), "utf8");
      const fm = frontmatter(text);
      expect(fm.name).toBe(file.replace(/\.md$/, ""));
      expect(fm.description.length).toBeGreaterThan(40);
      expect(fm.tools, `${file}: missing tools`).toBeTruthy();
      expect(fm.tools.split(",").map((t) => t.trim()).sort()).toEqual([...ROLE_TOOLS[fm.name]].sort());
      if (fm.color) expect(COLORS.has(fm.color)).toBe(true);
      expect(fm.model).toBe("inherit");
      expect(fm.memory).toBeUndefined();
      expect(fm.mcpServers).toBeUndefined();
      expect(text).toContain("AGENTS.md");
    });
  }

  it("frontmatter verdraagt CRLF, geen slotregel en gevouwen waarden", () => {
    expect(frontmatter("---\r\nname: a\r\ncolor: red\r\n---")).toEqual({ name: "a", color: "red" });
    expect(frontmatter("---\nname: a\ndescription: >\n  regel een\n  regel twee\n---\n").description).toBe("regel een regel twee");
  });

  it.each(["security-engineer", "devops-engineer", "bookingpage-reviewer"])("%s heeft uitsluitend inspectietools", (name) => {
    const fm = frontmatter(readFileSync(path.join(dir, `${name}.md`), "utf8"));
    expect(fm.tools.split(",").map((tool) => tool.trim()).sort()).toEqual(["Glob", "Grep", "Read"]);
  });

  it("teamwerk requires explicit invocation and no broad tool grants", () => {
    const fm = frontmatter(readFileSync(path.resolve(dir, "../skills/teamwerk/SKILL.md"), "utf8"));
    expect(fm.name).toBe("teamwerk");
    expect(fm["disable-model-invocation"]).toBe("true");
    expect(fm["allowed-tools"]).toBeUndefined();
  });
});
