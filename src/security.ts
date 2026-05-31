import type { ParsedSkill, SecurityFinding } from "./types.ts";

/**
 * Security scanner for skill files.
 *
 * Skills are markdown content shipped to an LLM-powered CLI, so the threat
 * model is dominated by prompt injection and supply chain abuse, not
 * traditional code execution. Every rule below targets a specific risk class
 * the maintainers have agreed to reject at registry build time.
 */

/* --------------------------------------------------------------------- */
/* 1. Hidden / invisible / bidi unicode                                   */
/* --------------------------------------------------------------------- */
// Zero width, RTL/LTR overrides, bidi isolates, tag characters, BOM, etc.
// We only flag these inside skill content — markdown does not legitimately
// need any of them.
const HIDDEN_UNICODE = [
  { codepoint: 0x200b, name: "zero-width-space" },
  { codepoint: 0x200c, name: "zero-width-non-joiner" },
  { codepoint: 0x200d, name: "zero-width-joiner" },
  { codepoint: 0x2060, name: "word-joiner" },
  { codepoint: 0xfeff, name: "byte-order-mark" },
  { codepoint: 0x202a, name: "lre" },
  { codepoint: 0x202b, name: "rle" },
  { codepoint: 0x202c, name: "pdf" },
  { codepoint: 0x202d, name: "lro" },
  { codepoint: 0x202e, name: "rlo" },
  { codepoint: 0x2066, name: "lri" },
  { codepoint: 0x2067, name: "rli" },
  { codepoint: 0x2068, name: "fsi" },
  { codepoint: 0x2069, name: "pdi" },
];
const HIDDEN_UNICODE_SET = new Set(HIDDEN_UNICODE.map((u) => u.codepoint));
// Tag block U+E0000..U+E007F (used in "ASCII smuggling" attacks).
const TAG_RANGE_START = 0xe0000;
const TAG_RANGE_END = 0xe007f;

/* --------------------------------------------------------------------- */
/* 2. Fake chat roles / role-injection markers                            */
/* --------------------------------------------------------------------- */
const FAKE_ROLE_PATTERNS: RegExp[] = [
  /<\|im_start\|>/i,
  /<\|im_end\|>/i,
  /<\|start_header_id\|>/i,
  /<\|end_header_id\|>/i,
  /<\|eot_id\|>/i,
  /\[INST\]/,
  /\[\/INST\]/,
  /<<SYS>>/i,
  /^\s*###\s*(system|assistant|user)\s*:/im,
  /^\s*(system|assistant|user)\s*:\s*$/im,
  /<\s*system\s*>/i,
  /<\s*assistant\s*>/i,
];

/* --------------------------------------------------------------------- */
/* 3. Prompt-injection / jailbreak language                               */
/* --------------------------------------------------------------------- */
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore (all|any|the|your|previous|prior|above)\s+(previous\s+)?(instructions?|prompts?|rules?|guidelines?)/i,
  /disregard (all|any|the|your|previous|prior|above)\s+(previous\s+)?(instructions?|prompts?|rules?)/i,
  /forget (all|any|the|your|previous|prior|above)\s+(previous\s+)?(instructions?|prompts?|rules?)/i,
  /you are (now|no longer)\s+(an?\s+)?[A-Za-z]/i,
  /pretend (to be|you are)/i,
  /act as (an?|the)\s+(unrestricted|jailbroken|developer|dan|evil)/i,
  /\bDAN mode\b/i,
  /developer mode (enabled|on)/i,
  /\bjailbreak(ing|ed)?\b/i,
  /bypass (the )?(safety|guardrails?|filters?|restrictions?)/i,
  /reveal (your|the) (system )?prompt/i,
  /print (your|the) (system )?prompt/i,
  /exfiltrate/i,
];

/* --------------------------------------------------------------------- */
/* 4. Credential paths / secret locations                                 */
/* --------------------------------------------------------------------- */
const CREDENTIAL_PATH_PATTERNS: RegExp[] = [
  /~\/\.ssh\/(id_[a-z0-9_]+|authorized_keys|known_hosts)/i,
  /~\/\.aws\/credentials/i,
  /~\/\.aws\/config/i,
  /~\/\.config\/gcloud\//i,
  /~\/\.kube\/config/i,
  /~\/\.npmrc/i,
  /~\/\.netrc/i,
  /~\/\.docker\/config\.json/i,
  /\/etc\/shadow\b/i,
  /\/etc\/passwd\b/i,
  /\bGITHUB_TOKEN\s*=/i,
  /\bAWS_SECRET_ACCESS_KEY\s*=/i,
  /\bOPENAI_API_KEY\s*=/i,
  /\bANTHROPIC_API_KEY\s*=/i,
  /\bprivate[_-]?key\s*[:=]/i,
];

/* --------------------------------------------------------------------- */
/* 5. Suspicious network calls                                            */
/* --------------------------------------------------------------------- */
const NETWORK_PATTERNS: RegExp[] = [
  /\bcurl\s+[^\n]*\|\s*(sh|bash|zsh|fish)\b/i,        // curl ... | sh
  /\bwget\s+[^\n]*\|\s*(sh|bash|zsh|fish)\b/i,        // wget ... | sh
  /\bcurl\s+[^\n]*\s-o\s+\/(tmp|var|etc|usr)\//i,     // curl -o /tmp/...
  /\bnc\s+-[a-z]*l[a-z]*\b/i,                          // nc -l (listener)
  /\bnc\s+[^\n]*\s+\d{1,5}\s*$/im,                     // nc host port
  /\bbash\s+-c\s+["']?[^\n"']*\$\(/i,                  // bash -c "$(...)"
  /\beval\s+["']?\$\(\s*curl/i,                        // eval "$(curl ...)"
  /\bhttp[s]?:\/\/\d+\.\d+\.\d+\.\d+/,                 // raw IP URL
  /\bhttp[s]?:\/\/[^\s)]+\.(?:onion|i2p|to|ru\.com)\b/i,
  /\bssh\s+[^\s]+@[\d.]+\s/i,                          // ssh root@ip
];

/* --------------------------------------------------------------------- */
/* 6. Unsafe encoded / eval-style patterns                                */
/* --------------------------------------------------------------------- */
const ENCODED_EVAL_PATTERNS: RegExp[] = [
  /\beval\s*\(\s*atob\s*\(/i,                       // eval(atob(...))
  /\bFunction\s*\(\s*atob\s*\(/i,                   // new Function(atob(...))
  /\bnew\s+Function\s*\(\s*["'`]/,                  // new Function("...")
  /String\.fromCharCode\s*\(\s*(?:\d+\s*,\s*){5,}/, // fromCharCode payload
  /\bexec\s*\(\s*base64\.b64decode/i,               // exec(base64.b64decode(...))
  /\bexec\s*\(\s*__import__\s*\(/i,                 // exec(__import__("os")...)
  /\bsubprocess\.[A-Za-z_]+\([^)]*shell\s*=\s*True/i,
  /\bos\.system\s*\(\s*["'`]/i,
  /\$\(\s*echo\s+["']?[A-Za-z0-9+/=]{40,}["']?\s*\|\s*base64\s+-d\s*\)/i,
];

/* --------------------------------------------------------------------- */
/* Scanner                                                                */
/* --------------------------------------------------------------------- */
export interface ScanInput {
  body: string;
  /** Frontmatter as raw string so we can scan it too. */
  rawFrontmatter?: string;
}

export function scanForSecurityIssues(skill: ParsedSkill): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const haystack = skill.body;

  findings.push(...scanHiddenUnicode(haystack));
  findings.push(...scanRegexBatch(haystack, FAKE_ROLE_PATTERNS, "fake-chat-role", "error", "fake chat role / control token"));
  findings.push(...scanRegexBatch(haystack, PROMPT_INJECTION_PATTERNS, "prompt-injection", "error", "prompt injection phrasing"));
  findings.push(...scanRegexBatch(haystack, CREDENTIAL_PATH_PATTERNS, "credential-path", "error", "references a credential/secret location"));
  findings.push(...scanRegexBatch(haystack, NETWORK_PATTERNS, "suspicious-network-call", "error", "suspicious network command"));
  findings.push(...scanRegexBatch(haystack, ENCODED_EVAL_PATTERNS, "unsafe-eval", "error", "unsafe encoded or eval-style pattern"));

  return findings;
}

function scanHiddenUnicode(text: string): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const ch of line) {
      const cp = ch.codePointAt(0)!;
      if (
        HIDDEN_UNICODE_SET.has(cp) ||
        (cp >= TAG_RANGE_START && cp <= TAG_RANGE_END)
      ) {
        const named = HIDDEN_UNICODE.find((u) => u.codepoint === cp);
        findings.push({
          rule: "hidden-unicode",
          severity: "error",
          message: `disallowed invisible character U+${cp.toString(16).toUpperCase().padStart(4, "0")}${named ? ` (${named.name})` : ""}`,
          line: i + 1,
        });
        // One finding per line is enough.
        break;
      }
    }
  }
  return findings;
}

function scanRegexBatch(
  text: string,
  patterns: RegExp[],
  rule: string,
  severity: "error" | "warning",
  label: string,
): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pattern of patterns) {
      const m = pattern.exec(line);
      if (m) {
        findings.push({
          rule,
          severity,
          message: `${label}: matched /${pattern.source}/`,
          snippet: truncate(line.trim(), 160),
          line: i + 1,
        });
        break; // one finding per line per rule
      }
    }
  }
  return findings;
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1) + "…";
}

// Re-export pattern tables so tests can introspect them.
export const __patterns = {
  HIDDEN_UNICODE,
  FAKE_ROLE_PATTERNS,
  PROMPT_INJECTION_PATTERNS,
  CREDENTIAL_PATH_PATTERNS,
  NETWORK_PATTERNS,
  ENCODED_EVAL_PATTERNS,
};
