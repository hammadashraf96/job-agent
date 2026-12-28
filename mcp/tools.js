// What the server can do. Each tool: { description, inputSchema, run(args) → data }.
import { BOARDS, list, describe, titleFits, placeFits, terms } from "../lib/boards.js";
import { SITES, siteFor, searchSite, readJobPage, searchAdzuna } from "./sites.js";
import { slugs, closest, searchRemote, str, num, DATA } from "./elsewhere.js";

const day = (d) => (!d ? "" : typeof d === "string" ? d : new Date(d).toISOString()).slice(0, 10); // Lever sends a number
const KINDS = ["greenhouse", "lever", "ashby", "smartrecruiters", "workable"];
const all = Object.values(BOARDS).flat(), stop = () => AbortSignal.timeout(60000);

export const TOOLS = {
  search_company_jobs: {
    description: `Search live openings on the job boards of ${all.length} chip, space, robotics, device and energy companies (their public feeds, which are open to programs). Use get_company_job for a description.` + DATA,
    inputSchema: { type: "object", properties: { titles: { ...str("Titles to look for, separated by commas; empty finds every job"), default: "" }, places: { ...str("Cities or states, separated by commas; empty finds everywhere"), default: "" }, limit: num("How many jobs", 1, 100, 25) } },
    run: async ({ titles, places, limit }) => {
      const failed = [], signal = stop(), found = (await Promise.all(all.map((b) => list(b, signal).catch((e) => (failed.push(`${b[0]}: ${e.message}`), []))))).flat().filter((j) => titleFits(j.title, terms(titles)) && placeFits(j.place, terms(places)));
      found.sort((a, b) => new Date(b.posted || 0) - new Date(a.posted || 0));
      return { total: found.length, jobs: found.slice(0, limit).map(({ id, title, company, place, posted, url }) => ({ id, title, company, place, posted: day(posted), url })), ...(failed.length && { failed }) };
    },
  },
  find_on_company_site: {
    description: "Find a job on the employer's own job board, to apply there instead of through Indeed, LinkedIn, Google or another job board. Give the company and title as the other board shows them. Searches these employers' own sites: " + SITES.map((s) => s[0]).join(", ") + ". For others it guesses the board's address from the name, so check the company is the right one. If nothing is found, search the web for the company's careers page and use read_job_page." + DATA,
    inputSchema: { type: "object", required: ["company"], properties: { company: str("Company name, such as: Rocket Lab"), title: { ...str("Job title; empty lists the newest jobs"), default: "" }, place: { ...str("City or state, such as: Texas; empty finds everywhere, including abroad"), default: "" }, limit: num("How many jobs", 1, 25, 5) } },
    run: async ({ company, title, place, limit }) => {
      const here = (j) => /^\d+ locations$/i.test(j.place) || placeFits(j.place, terms(place).slice(0, 1));
      const own = siteFor(company);
      if (own) { const jobs = closest((await searchSite(own, title, place)).filter(here), title); return { found: jobs.length > 0, jobs: jobs.slice(0, limit) }; }
      const known = all.filter((b) => b[0].toLowerCase() === company.trim().toLowerCase()), signal = stop();
      const failed = [], look = async (boards) => (await Promise.all(boards.map((b) => list(b, signal).catch((e) => (/no job board/.test(e.message) || failed.push(`${b[1]}: ${e.message}`), []))))).flat().filter((j, i, l) => l.findIndex((x) => x.url === j.url) === i); // some boards answer to any case
      const guess = (kinds) => slugs(company).flatMap((s) => kinds.map((k) => [company, k, s]));
      let jobs = await look(known.length ? known : guess(KINDS.slice(0, 4)));
      if (!jobs.length && !known.length) jobs = await look(guess(["workable"]).filter((b) => b[2] === b[2].toLowerCase())); // last, as it limits how often it can be asked
      return { found: jobs.length > 0, open_jobs: jobs.length, jobs: closest(jobs.filter(here), title).slice(0, limit).map(({ id, title, place, posted, apply }) => ({ id, title, place, posted: day(posted), apply })), ...(failed.length && { failed }) };
    },
  },
  read_job_page: {
    description: "Read one job from the employer's own page: title, place, pay, dates and description. This is the data Google Jobs is built from, so to cover what Google Jobs would, search the web for the job, then read the employer's page with this. It respects each site's rules for programs." + DATA,
    inputSchema: { type: "object", required: ["url"], properties: { url: str("The job's https address") } },
    run: ({ url }) => readJobPage(url),
  },
  search_adzuna_jobs: {
    description: "Search US jobs across thousands of sites with Adzuna. Needs the user's own free key. Name Adzuna as the source, with its link, and use find_on_company_site to apply directly." + DATA,
    inputSchema: { type: "object", required: ["keywords"], properties: { keywords: str("Job title or skills"), location: { ...str("City or state"), default: "" }, days: num("Posted in the last this many days", 1, 60, 14), limit: num("How many jobs", 1, 50, 10) } },
    run: (q) => searchAdzuna(q),
  },
  search_remote_jobs: {
    description: "Search remote jobs open to people in the US, from Himalayas (himalayas.app). Name Himalayas as the source when you show them, and use find_on_company_site to apply directly." + DATA,
    inputSchema: { type: "object", required: ["keywords"], properties: { keywords: str("Job title or skills"), limit: num("How many jobs", 1, 20, 10) } },
    run: ({ keywords, limit }) => searchRemote(keywords, limit),
  },
  get_company_job: {
    description: "The full description and apply link of one job found with search_company_jobs or find_on_company_site." + DATA,
    inputSchema: { type: "object", required: ["id"], properties: { id: str("The job's id from one of those searches") } },
    run: async ({ id }) => {
      const [kind, tok] = id.split("/"), board = all.find((b) => b[1] === kind && b[2] === tok) || (KINDS.includes(kind) && /^[\w.-]+$/.test(tok || "") && [tok, kind, tok]), job = board && (await list(board, stop())).find((j) => j.id === id);
      if (!job) throw new Error("No open job has that id. Search again: it may have closed.");
      await describe(job, stop()); return job;
    },
  },
};

// Tools kept on this computer only, if there are any (see lock.js).
try { Object.assign(TOOLS, (await import("./linkedin.js")).TOOLS); } catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }

/** Checks the arguments against a tool's schema, fills in the defaults and runs it. */
export async function call(name, given = {}) {
  const tool = Object.hasOwn(TOOLS, name) && TOOLS[name]; if (!tool) throw new Error(`There is no tool called ${name}.`);
  const { properties, required = [] } = tool.inputSchema, args = {};
  for (const k of Object.keys(given)) if (!Object.hasOwn(properties, k)) throw new Error(`${name} has no option "${k}".`);
  for (const [k, p] of Object.entries(properties)) {
    const v = given[k] ?? p.default;
    if (v === undefined || (required.includes(k) && v === "")) { if (required.includes(k)) throw new Error(`${name} needs "${k}".`); continue; }
    if (p.type === "integer" ? !Number.isInteger(v) || v < p.minimum || v > p.maximum : typeof v !== p.type || (p.type === "string" && v.length > 300)) throw new Error(`"${k}" should be ${p.type === "integer" ? `a whole number from ${p.minimum} to ${p.maximum}` : `a ${p.type}`}.`);
    args[k] = v;
  }
  return tool.run(args);
}
