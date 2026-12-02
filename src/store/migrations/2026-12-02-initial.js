// Initial collections for the league side of race-core.

export const id = '2026-12-02-initial';
export const description = 'league, entity and results collections';

export function up(doc) {
  for (const name of [
    'leagues',
    'seasons',
    'rounds',
    'sessions',
    'drivers',
    'teams',
    'classes',
    'tracks',
    'entryLists',
    'results',
  ]) {
    if (!Array.isArray(doc[name])) doc[name] = [];
  }
  return doc;
}
