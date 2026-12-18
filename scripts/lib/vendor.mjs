import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** @param {string} rootDir */
export function verifyVendor(rootDir) {
  const dir = join(rootDir, 'engine/vendor');
  const entries = JSON.parse(readFileSync(join(dir, 'VENDOR.json'), 'utf8'));
  const problems = [];
  for (const { file, sha256, bytes } of entries) {
    let data;
    try {
      data = readFileSync(join(dir, file));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      problems.push({ file, reason: 'missing', expected: sha256, actual: null });
      continue;
    }
    const hash = createHash('sha256').update(data).digest('hex');
    if (hash !== sha256) {
      problems.push({ file, reason: 'hash-mismatch', expected: sha256, actual: hash });
    }
    if (data.length !== bytes) {
      problems.push({ file, reason: 'size-mismatch', expected: bytes, actual: data.length });
    }
  }
  return { ok: problems.length === 0, problems };
}
