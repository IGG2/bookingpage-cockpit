/** Admin Core v0.1.0: tenant-local role decisions, no user provisioning or auth provider. */
export const ADMIN_CORE_VERSION = "0.1.0";
export type AdminRole = "owner" | "admin" | "staff" | "viewer";
export type AdminPermission = "read" | "operate" | "configure" | "manage_staff" | "manage_owners" | "release";
export type Membership = { readonly businessId: string; readonly userId: string; readonly role: AdminRole; readonly active: boolean };
export type MembershipCommand = { readonly userId: string; readonly role: AdminRole; readonly active: boolean };
const rolePermissions: Readonly<Record<AdminRole, readonly AdminPermission[]>> = {
  owner:["read","operate","configure","manage_staff","manage_owners","release"],
  admin:["read","operate","configure","manage_staff"],
  staff:["read","operate"],
  viewer:["read"],
};
const validId = (id: string) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const isRole = (r: string): r is AdminRole => Object.hasOwn(rolePermissions,r);
function scope(businessId: string, members: readonly Membership[]) {
  if (!validId(businessId)) throw new Error("Ongeldige werkruimte");
  const seen = new Set<string>();
  for (const m of members) {
    if (m.businessId !== businessId || !validId(m.userId) || !isRole(m.role) || typeof m.active !== "boolean" || seen.has(m.userId)) throw new Error("Ongeldig lidmaatschap of werkruimte");
    seen.add(m.userId);
  }
}
export function canAdmin(businessId: string, members: readonly Membership[], actorId: string, permission: AdminPermission): boolean {
  scope(businessId,members);
  const actor = members.find(m => m.userId === actorId && m.active);
  return !!actor && rolePermissions[actor.role].includes(permission);
}
export type MembershipAudit = { readonly businessId: string; readonly actorId: string; readonly targetId: string; readonly action: "membership.changed"; readonly previousRole: AdminRole | null; readonly nextRole: AdminRole; readonly previousActive: boolean | null; readonly nextActive: boolean };
/** Must run against trusted persisted membership under the same tenant lock as persistence.
 * Adding a membership does not create an identity or invite; server verifies target identity.
 */
export function changeMembership(businessId: string, members: readonly Membership[], actorId: string, command: MembershipCommand): {
  members: readonly Membership[]; audit: MembershipAudit | null;
} {
  scope(businessId,members);
  if (!validId(command.userId) || !isRole(command.role) || typeof command.active !== "boolean") throw new Error("Ongeldige lidmaatschapswijziging");
  const actor = members.find(m => m.userId === actorId && m.active);
  const target = members.find(m => m.userId === command.userId);
  if (!actor || !rolePermissions[actor.role].includes("manage_staff") || actor.userId === command.userId) throw new Error("Geen toegang tot lidmaatschapswijziging");
  if (actor.role !== "owner" && ([command.role,target?.role].some(r => r === "owner" || r === "admin"))) throw new Error("Geen toegang tot rolwijziging");
  if (target?.role === command.role && target.active === command.active) return {members,audit:null};
  const entry: Membership = {businessId,userId:command.userId,role:command.role,active:command.active};
  const next = target ? members.map(m => m.userId === command.userId ? entry : m) : [...members,entry];
  if (!next.some(m => m.active && m.role === "owner")) throw new Error("Ten minste één actieve eigenaar vereist");
  return { members:next,audit:{businessId,actorId,targetId:command.userId,action:"membership.changed",previousRole:target?.role ?? null,nextRole:entry.role,previousActive:target?.active ?? null,nextActive:entry.active} };
}
