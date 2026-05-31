import { readFile } from "node:fs/promises";
import path from "node:path";
import type { RevocationList, TrustRules } from "./types.ts";

export const DATA_DIR = path.resolve(import.meta.dir, "..", "data");

export async function loadTrustRules(file = path.join(DATA_DIR, "trust-rules.json")): Promise<TrustRules> {
  const raw = await readFile(file, "utf8");
  const parsed = JSON.parse(raw) as TrustRules;
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`trust-rules.json is malformed`);
  }
  return parsed;
}

export async function loadCategories(file = path.join(DATA_DIR, "categories.json")): Promise<string[]> {
  const raw = await readFile(file, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.some((x) => typeof x !== "string")) {
    throw new Error(`categories.json must be a string array`);
  }
  return parsed as string[];
}

export async function loadRevocations(file = path.join(DATA_DIR, "revocations.json")): Promise<RevocationList> {
  const raw = await readFile(file, "utf8");
  const parsed = JSON.parse(raw) as RevocationList;
  if (!parsed || !Array.isArray(parsed.revoked)) {
    throw new Error(`revocations.json must have shape { revoked: [...] }`);
  }
  return parsed;
}

/**
 * Returns true if the (name, version) pair has been withdrawn.
 * Version "*" in the list means "every version of this skill".
 */
export function isRevoked(
  list: RevocationList,
  name: string,
  version: string,
): boolean {
  return list.revoked.some(
    (r) => r.name === name && (r.version === "*" || r.version === version),
  );
}
