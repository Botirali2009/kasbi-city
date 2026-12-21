export type ClassmateFaceRole = 'classmate' | 'student';

export interface ClassmateFaceEntry {
  /** Folder name under public/faces/<id>/ (no real full name, no spaces). */
  id: string;
  /** Optional short nickname only. Never store full first + last names. */
  alias?: string;
  /** 'classmate' assigns uniquely to Room 101 (actors 4..8); 'student' to Room 201 (actors 9..13). */
  role: ClassmateFaceRole;
  /** Set to false (or delete this entry + folder) to immediately revert the NPC to a random default face. */
  enabled: boolean;
  /** Optional override: set false if only providing face.webp (skips head.glb check). */
  headGlb?: boolean;
  /** Optional override: set false if only providing head.glb (skips face.webp check). */
  faceTexture?: boolean;
}

/** Performance target budgets documented for Stage 8 classmate assets. */
export const FACE_ASSET_BUDGET = {
  maxHeadTriangles: 5000,
  textureSizeHigh: 512,
  textureSizeLow: 256,
  lodSwapDistanceLow: 16,
  lodSwapDistanceHigh: 24,
} as const;

/**
 * Consent-gated classmate face registry (Stage 8).
 *
 * Privacy rules:
 * - Add an entry ONLY with the classmate's (and parents') explicit consent.
 * - Never commit raw source photos; keep only processed head.glb or face.webp in public/faces/<id>/.
 * - To remove someone's face, delete their entry below (or set enabled: false) and remove public/faces/<id>/.
 *
 * Example (keep disabled until asset files are placed in public/faces/sinfdosh-1/):
 * { id: 'sinfdosh-1', alias: 'Ali', role: 'classmate', enabled: false }
 */
export const CLASSMATE_FACES: ClassmateFaceEntry[] = [
  // Stage 8 live test portrait: stylized historical figure (Alisher Navoiy, public domain likeness).
  // To revert to random procedural face, set enabled: false or delete this entry + public/faces/navoiy-test/.
  {
    id: 'navoiy-test',
    alias: 'Navoiy (sinov)',
    role: 'classmate',
    enabled: true,
    headGlb: false,
    faceTexture: true,
  },
];

/** Returns enabled, uniquely keyed entries (deduplicated by id). */
export function getActiveClassmateFaces(): ClassmateFaceEntry[] {
  const seen = new Set<string>();
  const active: ClassmateFaceEntry[] = [];
  for (let i = 0; i < CLASSMATE_FACES.length; i++) {
    const entry = CLASSMATE_FACES[i];
    if (!entry.enabled || !entry.id.trim() || seen.has(entry.id)) continue;
    seen.add(entry.id);
    active.push(entry);
  }
  return active;
}
