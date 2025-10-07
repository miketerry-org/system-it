// scanFiles.js

"uses strict";

import fs from "fs";
import path from "path";

/**
 * A custom file rule / matcher.
 * @typedef {Object} FileRule
 * @property {string} type – The label or “type” to attach (e.g. "controller", "tenant")
 * @property {(filename: string, relPath: string, fullPath: string) => boolean} test
 *   A predicate that returns true if this rule matches the file.
 */

/**
 * Options to control scanning behavior.
 * @typedef {Object} ScanOptions
 * @property {string[]} [skipDirs] – Directory names to skip (e.g. ["node_modules", ".git"])
 * @property {FileRule[]} [patterns] – Custom rules with `type` + `test` for file matching
 * @property {string[]} [wildcardMasks] – Wildcard filename masks (e.g. ["*.js", "*.secret"])
 */

/**
 * Convert a wildcard mask (like "*.js") into a RegExp that matches filenames.
 * @param {string} mask
 * @returns {RegExp}
 */
function maskToRegex(mask) {
  const escaped = mask.replace(/[-[\]{}()+?.\\^$|]/g, "\\$&");
  const regexStr = "^" + escaped.replace(/\*/g, ".*") + "$";
  return new RegExp(regexStr);
}

/**
 * Scans a directory tree synchronously and returns matches based on custom patterns
 * and/or wildcard masks.
 *
 * If `patterns` is nonempty, matched files come as objects `{ type, path }`.
 * If only wildcardMasks are given, matched files are returned as absolute path strings.
 * If both are given, pattern-matched files are returned as objects and wildcard matches
 * for unmapped files are strings.
 *
 * @param {string} [rootDir = process.cwd()] – Starting directory
 * @param {ScanOptions} [options = {}]
 * @returns {Array<{ type: string, path: string } | string>}
 */
export default function scanFiles(rootDir = process.cwd(), options = {}) {
  const { skipDirs = [], patterns = [], wildcardMasks = [] } = options;

  const wildcardRegexes = wildcardMasks.map(maskToRegex);
  const results = [];

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (err) {
      // Could not read directory (permissions etc.) — skip
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath);

      if (entry.isDirectory()) {
        if (!skipDirs.includes(entry.name)) {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        const filename = entry.name;

        // Try matching via patterns first
        let matched = false;
        for (const rule of patterns) {
          try {
            if (rule.test(filename, relPath, fullPath)) {
              results.push({ type: rule.type, path: fullPath });
              matched = true;
              break;
            }
          } catch (e) {
            // ignore errors in rule tests
          }
        }
        if (matched) {
          continue;
        }

        // Fallback: match via wildcard masks
        for (const rx of wildcardRegexes) {
          if (rx.test(filename)) {
            results.push(fullPath);
            break;
          }
        }
      }
    }
  }

  walk(rootDir);
  return results;
}
