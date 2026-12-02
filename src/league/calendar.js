// Season calendar: rounds sorted by date, with problems flagged so an
// organiser can fix them (two rounds on one date, numbering out of date order,
// rounds outside the season year, gaps in numbering).

import { trackLabel } from '../entities/tracks.js';

export function buildCalendar(rounds, { season, tracks = [] } = {}) {
  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const sorted = rounds
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.number - b.number));
  const issues = [];

  const byDate = new Map();
  for (const r of sorted) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r.id);
  }
  for (const [date, ids] of byDate) {
    if (ids.length > 1) issues.push({ type: 'date-clash', date, rounds: ids });
  }

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].number < sorted[i - 1].number) {
      issues.push({
        type: 'order-mismatch',
        rounds: [sorted[i - 1].id, sorted[i].id],
        message: `Round ${sorted[i].number} is dated after round ${sorted[i - 1].number}`,
      });
    }
  }

  const numbers = rounds.map((r) => r.number).sort((a, b) => a - b);
  for (let i = 0; i < numbers.length; i++) {
    if (numbers[i] !== i + 1) {
      issues.push({ type: 'number-gap', expected: i + 1, found: numbers[i] });
      break;
    }
  }

  if (season) {
    for (const r of sorted) {
      if (!r.date.startsWith(`${season.year}-`)) {
        issues.push({ type: 'outside-season', round: r.id, date: r.date, year: season.year });
      }
    }
  }

  const flagged = new Set(issues.filter((i) => i.type === 'date-clash').flatMap((i) => i.rounds));
  const entries = sorted.map((r) => ({
    id: r.id,
    number: r.number,
    name: r.name,
    date: r.date,
    trackId: r.trackId,
    track: trackLabel(trackById.get(r.trackId)) || r.trackId,
    clash: flagged.has(r.id),
  }));
  return { rounds: entries, issues };
}

/** First round on or after `today` (YYYY-MM-DD), or null when the season is over. */
export function nextRound(rounds, today) {
  const upcoming = rounds
    .filter((r) => r.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.number - b.number));
  return upcoming[0] || null;
}

export function describeIssue(issue) {
  switch (issue.type) {
    case 'date-clash':
      return `Rounds ${issue.rounds.join(', ')} share the date ${issue.date}`;
    case 'order-mismatch':
      return issue.message;
    case 'number-gap':
      return `Round numbers skip: expected ${issue.expected}, found ${issue.found}`;
    case 'outside-season':
      return `Round ${issue.round} on ${issue.date} is outside season year ${issue.year}`;
    default:
      return issue.type;
  }
}
