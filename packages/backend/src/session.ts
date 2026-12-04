// Session tokens (spec 04, section 2): 128 bit, cryptographically random, 32 hex characters.
import { randomBytes } from "node:crypto";

const TOKEN_BYTES = 16;

export function createToken(): string {
  return randomBytes(TOKEN_BYTES).toString("hex");
}
