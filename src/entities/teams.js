// Teams: a name and a colour used in tables and (later) on web pages.

import { Problems, checkString, isHexColour, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId } from './ids.js';
import { insert, replace, getById, sortBy, idSet } from './collection.js';

export const DEFAULT_TEAM_COLOUR = '#808080';

export function validateTeamInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('Team must be an object');
  const p = new Problems('team');
  const out = {};
  const name = checkString(p, input, 'name', { required: !partial, max: 80 });
  if (name !== undefined) out.name = name;
  if (input.colour !== undefined && input.colour !== '') {
    if (!isHexColour(input.colour)) p.add('colour', 'must be a hex colour like #1e90ff');
    else out.colour = input.colour.toLowerCase();
  }
  p.throwIfAny();
  return out;
}

export function addTeam(teams, input) {
  const fields = validateTeamInput(input);
  const { id, clash } = resolveId(input.id, fields.name, idSet(teams));
  if (clash) throw new ConflictError(`Team already exists: ${id}`, { kind: 'team', id });
  const sameName = teams.find((t) => t.name.toLowerCase() === fields.name.toLowerCase());
  if (sameName) throw new ConflictError(`A team named "${fields.name}" already exists`, { id: sameName.id });
  const team = { id, name: fields.name, colour: fields.colour ?? DEFAULT_TEAM_COLOUR };
  return { teams: insert(teams, team, 'Team'), team };
}

export function updateTeam(teams, id, patch) {
  const current = getById(teams, id, 'Team');
  const fields = validateTeamInput(patch, { partial: true });
  const team = { ...current, ...fields };
  return { teams: replace(teams, team, 'Team'), team };
}

export function listTeams(teams) {
  return sortBy(teams, (t) => t.name.toLowerCase());
}

export function lookupTeam(teams, ref) {
  if (ref === undefined || ref === null) return undefined;
  const text = String(ref).trim();
  if (!text) return undefined;
  return teams.find((t) => t.id === text) || teams.find((t) => t.name.toLowerCase() === text.toLowerCase());
}
