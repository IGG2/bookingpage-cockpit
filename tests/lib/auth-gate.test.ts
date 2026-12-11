import { expect, test } from "vitest";
import { gate } from "@/lib/auth-gate";

test("niet ingelogd op /vandaag → /login", () => expect(gate("/vandaag", { hasUser: false, demo: false })).toBe("/login"));
test("niet ingelogd op /login → blijft", () => expect(gate("/login", { hasUser: false, demo: false })).toBeNull());
test("ingelogd op /login → /vandaag", () => expect(gate("/login", { hasUser: true, demo: false })).toBe("/vandaag"));
test("root → /vandaag", () => expect(gate("/", { hasUser: true, demo: false })).toBe("/vandaag"));
test("demo-modus slaat login over", () => expect(gate("/pipeline", { hasUser: false, demo: true })).toBeNull());
test("auth-callback is altijd vrij", () => expect(gate("/auth/callback", { hasUser: false, demo: false })).toBeNull());
test("prospect-intake-API is zonder sessie bereikbaar (eigen sleutelcontrole)", () => expect(gate("/api/prospect-intake", { hasUser: false, demo: false })).toBeNull());
test("andere paden onder de intake-API blijven achter login", () => expect(gate("/api/prospect-intake/x", { hasUser: false, demo: false })).toBe("/login"));
