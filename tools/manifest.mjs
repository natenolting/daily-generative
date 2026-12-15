import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const RENDERER_VERSION = '1.2.0';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function gitProvenance(root) {
  const git = args => execFileSync('git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  try {
    return {
      commit: git(['rev-parse', 'HEAD']),
      dirty: git(['status', '--porcelain', '--untracked-files=normal']) !== '',
    };
  } catch {
    return { commit: null, dirty: null };
  }
}

export function createManifest({ instruction, post, seed, variations, source, browser, files, presentation, renderedAt = new Date().toISOString() }) {
  return {
    schemaVersion: 1,
    rendererVersion: RENDERER_VERSION,
    instruction,
    post,
    seed,
    variations,
    ...(presentation ? { presentation } : {}),
    renderedAt,
    source,
    environment: { node: process.version, platform: process.platform, arch: process.arch, browser },
    files: files.map(({ name, bytes }) => ({ name, size: bytes.length, sha256: sha256(bytes) })),
    publication: { status: 'unpublished', publishedAt: null, url: null },
  };
}
