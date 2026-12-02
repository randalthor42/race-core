// Tracks: name, layout and lap length in metres. `sectors` is reserved for
// sector analysis (roadmap) and is always null in v1.

import { Problems, checkString, checkInt, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId, slugify } from './ids.js';
import { insert, replace, getById, sortBy, idSet } from './collection.js';

export const TRACK_LENGTH_MIN_M = 500;
export const TRACK_LENGTH_MAX_M = 30000;

export function validateTrackInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('Track must be an object');
  const p = new Problems('track');
  const out = {};
  const name = checkString(p, input, 'name', { required: !partial, max: 80 });
  if (name !== undefined) out.name = name;
  const layout = checkString(p, input, 'layout', { required: false, max: 60 });
  if (layout !== undefined) out.layout = layout;
  const lengthM = checkInt(p, input, 'lengthM', {
    required: !partial,
    min: TRACK_LENGTH_MIN_M,
    max: TRACK_LENGTH_MAX_M,
  });
  if (lengthM !== undefined) out.lengthM = lengthM;
  p.throwIfAny();
  return out;
}

export function addTrack(tracks, input) {
  const fields = validateTrackInput(input);
  const layout = fields.layout ?? 'Grand Prix';
  const base = layout === 'Grand Prix' ? fields.name : `${fields.name} ${layout}`;
  const { id, clash } = resolveId(input.id, slugify(base), idSet(tracks));
  if (clash) throw new ConflictError(`Track already exists: ${id}`, { kind: 'track', id });
  const track = { id, name: fields.name, layout, lengthM: fields.lengthM, sectors: null };
  return { tracks: insert(tracks, track, 'Track'), track };
}

export function updateTrack(tracks, id, patch) {
  const current = getById(tracks, id, 'Track');
  const fields = validateTrackInput(patch, { partial: true });
  const track = { ...current, ...fields };
  return { tracks: replace(tracks, track, 'Track'), track };
}

export function listTracks(tracks) {
  return sortBy(tracks, (t) => `${t.name.toLowerCase()}|${t.layout.toLowerCase()}`);
}

export function trackLabel(track) {
  if (!track) return '';
  return track.layout && track.layout !== 'Grand Prix' ? `${track.name} (${track.layout})` : track.name;
}

export function lengthKm(track) {
  return Math.round(track.lengthM / 10) / 100;
}
