import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");
const frontmatterOf = (path: string) => {
  const match = read(path).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  expect(match, `Missing frontmatter: ${path}`).not.toBeNull();
  return match![1].replace(/\r\n/g, "\n");
};
describe("versioned Claude collaboration guardrails", () => {
  it("imports the shared engineering instructions instead of copying them", () => {
    expect(read("CLAUDE.md")).toContain("@AGENTS.md");
    expect(read("AGENTS.md")).toContain("single shared source");
  });

  it("defaults to planning and has no broad auto-allow grants", () => {
    const { permissions, enableAllProjectMcpServers } = JSON.parse(read(".claude/settings.json"));
    expect(enableAllProjectMcpServers).toBe(false);
    expect(permissions.defaultMode).toBe("plan");
    expect(permissions.disableBypassPermissionsMode).toBe("disable");
    expect(permissions.disableAutoMode).toBe("disable");
    expect(permissions.allow ?? []).toEqual([]);
    expect(permissions.ask).toEqual(expect.arrayContaining(["Bash(git push *)", "Bash(gh pr create *)", "Agent"]));
    expect(permissions.deny).toEqual(expect.arrayContaining([
      "mcp__*", "Read(.env)", "Read(.env.*)", "Read(**/.env)", "Read(**/.env.*)", "Edit(**/.env.*)", "Read(**/*.pem)", "Edit(**/*.key)",
      "Read(.npmrc)", "Read(.vercel/**)", "Read(**/.vercel/**)", "Read(**/.supabase/**)", "Read(~/.config/gh/**)",
      "Bash(gh pr merge *)", "Bash(gh pr review *)", "Bash(gh api *)",
      "Bash(vercel *)", "Bash(npx vercel *)", "Bash(supabase db push *)",
      "Bash(supabase functions deploy *)", "Bash(supabase secrets *)",
      "Bash(git push *--force*)", "Bash(git push *+*)", "Bash(git push *--delete*)",
      "Bash(gh auth *)", "Bash(gh secret *)", "Bash(gh issue *)", "Bash(gh run *)",
      "Bash(gh pr edit *)", "Bash(gh pr comment *)", "Bash(gh pr reopen *)",
      "Edit(.claude/**)", "Edit(CLAUDE.md)", "Edit(AGENTS.md)", "Edit(.github/**)", "Edit(.gitignore)", "Edit(docs/engineering/agent-team.md)", "Edit(docs/engineering/claude-collaboration.md)", "Edit(docs/engineering/claude-runtime-validation.md)", "Edit(tests/claude-config.test.ts)", "Edit(tests/agents.test.ts)",
    ]));
    expect(permissions.deny.some((rule: string) => rule.includes("!.env.example"))).toBe(false);
  });

  it.each(["plan", "build", "review", "handoff"])("skill %s requires explicit invocation", (name) => {
    const frontmatter = frontmatterOf(`.claude/skills/bookingpage-${name}/SKILL.md`);
    expect(frontmatter).toContain(`name: bookingpage-${name}`);
    expect(frontmatter).toMatch(/^disable-model-invocation: true$/m);
    expect(frontmatter).not.toMatch(/^allowed-tools:/m);
  });

  it("restricts the static reviewer to read/search tools and no persistent memory", () => {
    const frontmatter = frontmatterOf(".claude/agents/bookingpage-reviewer.md");
    expect(frontmatter).toMatch(/^tools: Read, Grep, Glob$/m);
    expect(frontmatter).not.toMatch(/^memory:/m);
    expect(frontmatter).toMatch(/^model: inherit$/m);
  });

  it("excludes local Claude configuration from version control", () => {
    expect(read(".gitignore")).toContain("/.claude/settings.local.json");
    expect(read(".gitignore")).toContain("/CLAUDE.local.md");
  });
});
