import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
describe("versioned Claude collaboration guardrails", () => {
  it("imports the shared engineering instructions instead of copying them", () => {
    expect(read("CLAUDE.md")).toContain("@AGENTS.md");
    expect(read("AGENTS.md")).toContain("single shared source");
  });

  it("defaults to planning and has no broad auto-allow grants", () => {
    const { permissions } = JSON.parse(read(".claude/settings.json"));
    expect(permissions.defaultMode).toBe("plan");
    expect(permissions.disableBypassPermissionsMode).toBe("disable");
    expect(permissions.disableAutoMode).toBe("disable");
    expect(permissions.allow ?? []).toEqual([]);
    expect(permissions.ask).toContain("Bash(git push *)");
    expect(permissions.deny).toEqual(expect.arrayContaining([
      "Read(.env)", "Read(**/.env.*)", "Bash(gh pr merge *)",
      "Bash(vercel *--prod*)", "Bash(supabase db push *)",
      "Bash(git push *--force*)",
    ]));
  });

  it.each(["plan", "build", "review", "handoff"])("skill %s requires explicit invocation", (name) => {
    const frontmatter = read(`.claude/skills/bookingpage-${name}/SKILL.md`).split("---")[1];
    expect(frontmatter).toContain(`name: bookingpage-${name}`);
    expect(frontmatter).toMatch(/^disable-model-invocation: true$/m);
    expect(frontmatter).not.toMatch(/^allowed-tools:/m);
  });

  it("restricts the static reviewer to read/search tools and no persistent memory", () => {
    const frontmatter = read(".claude/agents/bookingpage-reviewer.md").split("---")[1];
    expect(frontmatter).toMatch(/^tools: Read, Grep, Glob$/m);
    expect(frontmatter).not.toMatch(/^memory:/m);
  });

  it("excludes local Claude configuration from version control", () => {
    expect(read(".gitignore")).toContain("/.claude/settings.local.json");
    expect(read(".gitignore")).toContain("/CLAUDE.local.md");
  });
});
