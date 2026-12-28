import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { assertSafeId, DATA_DIR, resolveInside } from '../core/paths.ts';
import { sha256String, writeJsonAtomic } from '../core/crypto.ts';
import { assertNotReferenceChannel } from '../core/config.ts';

export const CAST_DIR = join(DATA_DIR, 'elenco');

export const CastElementSchema = z.object({
  id: z.string().min(2).max(64),
  kind: z.enum(['character', 'location', 'prop']).default('character'),
  name: z.string().min(2).max(80),
  description: z.string().min(5).max(500),
  visual_style: z.string().max(240).default('editorial dark studio lighting, sharp lens'),
  seed: z.number().int().min(0).max(2_147_483_647).default(33033),
  voice_engine: z.string().max(40).default('edge'),
  voice_id: z.string().max(120).default('pt-BR-ThalitaMultilingualNeural'),
  reference_note: z.string().max(240).default('Original synthetic persona'),
  consent_confirmed: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
  spec_hash: z.string(),
});

export type CastElement = z.infer<typeof CastElementSchema>;

export function listCastElements(): CastElement[] {
  if (!existsSync(CAST_DIR)) return [];
  const out: CastElement[] = [];
  for (const name of readdirSync(CAST_DIR)) {
    if (!name.endsWith('.json')) continue;
    try {
      const raw = JSON.parse(readFileSync(join(CAST_DIR, name), 'utf8'));
      out.push(CastElementSchema.parse(raw));
    } catch { /* skip corrupt */ }
  }
  return out.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function saveCastElement(input: {
  id: string;
  kind?: 'character' | 'location' | 'prop';
  name: string;
  description: string;
  visual_style?: string;
  seed?: number;
  voice_engine?: string;
  voice_id?: string;
  reference_note?: string;
  consent_confirmed: boolean;
}): CastElement {
  const safeId = assertSafeId(input.id);
  const kind = input.kind ?? 'character';
  if (kind === 'character' && !input.consent_confirmed) {
    throw new Error('Explicit consent confirmation is required to store a character persona (anti-deepfake policy).');
  }
  assertNotReferenceChannel(input.name);
  assertNotReferenceChannel(input.reference_note || '');

  mkdirSync(CAST_DIR, { recursive: true });
  const now = new Date().toISOString();
  const filePath = resolveInside(CAST_DIR, `${safeId}.json`);
  const prev = existsSync(filePath)
    ? (JSON.parse(readFileSync(filePath, 'utf8')) as Partial<CastElement>)
    : null;

  const base = {
    id: safeId,
    kind,
    name: input.name.trim(),
    description: input.description.trim(),
    visual_style: (input.visual_style || 'editorial dark studio lighting, sharp lens').trim(),
    seed: Number.isFinite(input.seed) ? Math.max(0, Math.min(2_147_483_647, Math.floor(input.seed!))) : 33033,
    voice_engine: (input.voice_engine || 'edge').trim(),
    voice_id: (input.voice_id || 'pt-BR-ThalitaMultilingualNeural').trim(),
    reference_note: (input.reference_note || 'Original synthetic persona').trim(),
    consent_confirmed: Boolean(input.consent_confirmed),
    created_at: prev?.created_at || now,
    updated_at: now,
  };
  const parsed = CastElementSchema.parse({
    ...base,
    spec_hash: sha256String(`${base.id}|${base.kind}|${base.name}|${base.description}|${base.seed}`),
  });
  writeJsonAtomic(filePath, parsed);
  return parsed;
}

export function deleteCastElement(id: string): boolean {
  const safeId = assertSafeId(id);
  const filePath = resolveInside(CAST_DIR, `${safeId}.json`);
  if (!existsSync(filePath)) return false;
  rmSync(filePath, { force: true });
  return true;
}
