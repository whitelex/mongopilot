#!/usr/bin/env node
/**
 * Lightweight secret & personal-data scanner run before committing or in CI.
 * Exits non-zero if potential credentials, private keys, or personal paths leak.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const IGNORED_DIRS = new Set([
  ".git",
  ".next",
  "node_modules",
  ".vercel",
  "out",
  "build",
  "coverage",
]);

const IGNORED_FILES = new Set([
  "package-lock.json",
  "scan-secrets.mjs",
]);

const ALLOWED_URI_HOSTS = [
  "mongo.example.com",
  "example.com",
  "localhost",
  "127.0.0.1",
  "mongodb:27017",
  "cluster.example.net",
  "your-host",
  "host",
  "<host>",
];

const PATTERNS = [
  {
    name: "Private key block",
    regex: /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
  },
  {
    name: "GitHub token",
    regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  },
  {
    name: "Vercel token",
    regex: /\b(vcp|vck|vca)_[A-Za-z0-9]{20,}\b/g,
  },
  {
    name: "OpenAI / Anthropic API key",
    regex: /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{24,}\b/g,
  },
  {
    name: "AWS Access Key",
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    name: "Windows user home path",
    regex: /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/g,
  },
  {
    name: "macOS user home path",
    regex: /\/Users\/(?!example\b|username\b|runner\b)[A-Za-z0-9._-]+\//g,
  },
  {
    name: "Personal email address",
    regex: /\b[A-Za-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud|proton\.me|protonmail)\.com\b/gi,
  },
  {
    name: "MongoDB URI with non-placeholder host",
    regex: /mongodb(?:\+srv)?:\/\/[^\s"'`<>]+/gi,
    filter: (match) => {
      const lower = match.toLowerCase();
      if (
        lower.includes("placeholder") ||
        lower.includes("<user>") ||
        lower.includes("username:password") ||
        lower.includes("***:***@")
      ) {
        return false;
      }
      return !ALLOWED_URI_HOSTS.some((allowed) => lower.includes(allowed));
    },
  },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        walk(fullPath);
      }
      continue;
    }

    if (IGNORED_FILES.has(entry.name)) continue;
    if (entry.name.startsWith(".env") && entry.name !== ".env.example") {
      findings.push({ file: path.relative(ROOT, fullPath), rule: "Unexpected .env file in workspace" });
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if ([".png", ".jpg", ".jpeg", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".webp", ".pdf"].includes(ext)) {
      continue;
    }

    const content = fs.readFileSync(fullPath, "utf8");
    for (const pattern of PATTERNS) {
      pattern.regex.lastIndex = 0;
      let match;
      while ((match = pattern.regex.exec(content)) !== null) {
        if (pattern.filter && !pattern.filter(match[0])) continue;
        findings.push({
          file: path.relative(ROOT, fullPath),
          rule: pattern.name,
          sample: match[0].slice(0, 60),
        });
      }
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error("Secret/PII scan found potential issues:");
  for (const f of findings) {
    console.error(`  - ${f.file}: [${f.rule}] ${f.sample ?? ""}`);
  }
  process.exit(1);
}

console.log("Secret/PII scan passed with zero findings.");
