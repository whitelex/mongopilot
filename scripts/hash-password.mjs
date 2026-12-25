#!/usr/bin/env node
/**
 * Generate an ADMIN_PASSWORD_HASH value for MongoPilot using Node's built-in scrypt.
 * Usage:
 *   npm run hash-password
 *   node scripts/hash-password.mjs "your-strong-password"
 */
import crypto from "node:crypto";
import readline from "node:readline";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

async function main() {
  let password = process.argv[2];

  if (!password) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stderr,
    });
    password = await new Promise((resolve) => {
      rl.question("Enter password to hash (input is visible in terminal): ", (answer) => {
        rl.close();
        resolve(answer);
      });
    });
  }

  if (!password || password.length < 12) {
    console.error("Error: Password must be at least 12 characters.");
    process.exit(1);
  }

  console.log(hashPassword(password));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
