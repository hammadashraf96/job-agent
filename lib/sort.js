// Sorting openings by the skills they ask for, the way a deck of edge-notched cards is sorted with a needle. Pure functions, tested in test/.

/** The skills asked for most often across these jobs: [name, how many jobs ask, how many of those you lack]. */
export function mostAsked(jobs, limit = 10) {
  const n = new Map();
  for (const j of jobs) for (const [list, lack] of [[j.have, 0], [j.missing, 1]]) for (const s of list || []) { const x = n.get(s) || [s, 0, 0]; x[1]++; x[2] += lack; n.set(s, x); }
  return [...n.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}
/** What would open the most doors: skills missing from the resume, by how many of these jobs ask for them. */
export const gaps = (jobs, limit = 6) => mostAsked(jobs, Infinity).filter((x) => x[2] > 1).sort((a, b) => b[2] - a[2]).slice(0, limit).map(([s, , n]) => [s, n]);
/** Does this job stay in the tray when needles go through these skills? Only if it asks for every one. */
export const stays = (job, picks) => picks.every((s) => job.have?.includes(s) || job.missing?.includes(s));
/** The holes along a job's edge: true is cut open (on the resume), false is a closed hole. Open ones first, `most` at the longest. */
export function edge(job, most = 16) {
  const open = job.have?.length || 0, shut = job.missing?.length || 0, all = open + shut;
  if (all <= most) return [...Array(open).fill(true), ...Array(shut).fill(false)];
  const o = Math.round((open / all) * most); return [...Array(o).fill(true), ...Array(most - o).fill(false)];
}
