#!/usr/bin/env node
/**
 * Export a SIMKL watch history to CSV.
 *
 * Auth: SIMKL PIN (device code) flow — no redirect URI has to match the app
 * settings.  https://api.simkl.org/api-reference/authentication-pin.md
 * Data: GET /sync/all-items/{type}?extended=full&episode_watched_at=yes
 *
 * Usage:
 *   node scripts/export-simkl-history.mjs                       # asks for a PIN
 *   SIMKL_ACCESS_TOKEN=... node scripts/export-simkl-history.mjs  # skip auth
 *   node scripts/export-simkl-history.mjs --out simkl-history.csv
 */

import { createInterface } from "node:readline/promises";
import { writeFile } from "node:fs/promises";
import { stdin as input, stdout as output } from "node:process";

const API = "https://api.simkl.com";
const TYPES = ["movies", "shows", "anime"];

// ---------------------------------------------------------------------------
// Config (.env is read only for the public client id; values are never printed)
// ---------------------------------------------------------------------------

async function loadEnv() {
  const env = { ...process.env };
  try {
    const text = await (await import("node:fs/promises")).readFile(".env", "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match || match[1] in env) continue;
      env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    // No .env — rely on the real environment.
  }
  return env;
}

function parseArgs(argv) {
  const args = { out: "simkl-watch-history.csv" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--out" || argv[i] === "-o") args.out = argv[++i];
  }
  return args;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function api(path, { clientId, token, method = "GET", query = {}, body } = {}) {
  const url = new URL(path, API);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("app-name", "lets-stream");
  url.searchParams.set("app-version", "2.0");
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  const headers = { Accept: "application/json", "simkl-api-key": clientId };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    const detail =
      (payload && (payload.message || payload.error)) ||
      (typeof payload === "string" ? payload.slice(0, 300) : `HTTP ${response.status}`);
    throw new Error(`SIMKL ${method} ${url.pathname} failed (${response.status}): ${detail}`);
  }
  return payload;
}

// ---------------------------------------------------------------------------
// Auth — PIN flow
// ---------------------------------------------------------------------------

async function pinAuth(clientId) {
  const start = await api("/oauth/pin", { clientId });
  const interval = Math.max(Number(start.interval) || 5, 3);
  const deadline = Date.now() + (Number(start.expires_in) || 900) * 1000;
  const verificationUrl = start.verification_url || "https://simkl.com/pin/";

  console.log("\n──────────────────────────────────────────────────────");
  console.log("  Authorize this export in SIMKL:");
  console.log(`   1. Open  ${verificationUrl}`);
  console.log(`   2. Enter code:   ${start.user_code}`);
  console.log("──────────────────────────────────────────────────────\n");

  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(`Press Enter once you've approved code ${start.user_code}… `);
    if (answer === undefined) { /* unreachable, keeps linters quiet */ }
  } finally {
    rl.close();
  }

  while (Date.now() < deadline) {
    const status = await api(`/oauth/pin/${encodeURIComponent(start.user_code)}`, { clientId });
    if (status?.result === "OK" && status.access_token) return status.access_token;
    if (/slow down/i.test(status?.message ?? "")) {
      await sleep(interval * 2000);
      continue;
    }
    await sleep(interval * 1000);
  }
  throw new Error("PIN expired before authorization — run the script again.");
}

// ---------------------------------------------------------------------------
// Library fetch
// ---------------------------------------------------------------------------

async function fetchAllItems(clientId, token, type) {
  const params = { extended: "full", episode_watched_at: "yes" };
  try {
    return await api(`/sync/all-items/${type}`, { clientId, token, query: params });
  } catch (error) {
    // Large libraries can trip `max_items`; fall back to per-status chunks.
    if (!/max_items|too many items/i.test(error.message)) throw error;
    const merged = [];
    for (const status of ["watching", "plantowatch", "hold", "completed", "dropped"]) {
      const chunk = await api(`/sync/all-items/${type}/${status}`, {
        clientId,
        token,
        query: params,
      });
      const rows = chunk?.[type] ?? [];
      merged.push(...rows);
      await sleep(1100); // POST-free but keep well inside the GET budget
    }
    return { [type]: merged };
  }
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function csvCell(value) {
  if (value === undefined || value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const HEADERS = [
  "type",
  "title",
  "year",
  "season",
  "episode",
  "status",
  "watched_at",
  "episodes_watched",
  "total_episodes",
  "user_rating",
  "anime_type",
  "simkl_id",
  "imdb_id",
  "tmdb_id",
  "tvdb_id",
  "mal_id",
  "simkl_url",
];

function mediaOf(item, type) {
  if (Array.isArray(item)) return item[0] ?? {};
  if (type === "movies") {
    if (item.movie) return item.movie;
    if (item.show) return item.show;
    return item;
  }
  return item.show ?? item.anime ?? item.movie ?? item;
}

function simklUrl(type, ids, title) {
  if (!ids?.simkl) return "";
  const kind = type === "movies" ? "movies" : ids.slug ? `${type === "anime" ? "anime" : "tv"}` : type;
  const slug = ids.slug ? `/${ids.slug}` : "";
  return `https://simkl.com/${kind}/${ids.simkl}${slug}`;
}

function* rowsFor(type, item) {
  const media = mediaOf(item, type);
  const ids = media?.ids ?? {};
  const base = {
    type,
    title: media?.title ?? "",
    year: media?.year ?? "",
    status: item?.status ?? "",
    episodes_watched: item?.watched_episodes_count ?? "",
    total_episodes: item?.total_episodes_count ?? "",
    user_rating: item?.user_rating ?? "",
    anime_type: item?.anime_type ?? "",
    simkl_id: ids.simkl ?? "",
    imdb_id: ids.imdb ?? "",
    tmdb_id: ids.tmdb ?? "",
    tvdb_id: ids.tvdb ?? "",
    mal_id: ids.mal ?? "",
    simkl_url: simklUrl(type, ids, media?.title),
  };

  if (type === "movies") {
    yield { ...base, season: "", episode: "", watched_at: item?.last_watched_at ?? "" };
    return;
  }

  const seasons = Array.isArray(item?.seasons) ? item.seasons : [];
  const episodes = seasons.flatMap(season =>
    (season.episodes ?? []).map(episode => ({
      season: season.number,
      episode: episode.number,
      watched_at: episode.watched_at ?? undefined,
    }))
  );

  if (episodes.length > 0) {
    // One row per watched episode — this is the actual watch history.
    for (const ep of episodes) {
      // `?episode_watched_at=yes` gives a real per-episode timestamp; fall back
      // to the title-level `last_watched_at` when SIMKL did not return one.
      yield {
        ...base,
        season: ep.season,
        episode: ep.episode,
        watched_at: ep.watched_at ?? item?.last_watched_at ?? "",
        per_episode_date: Boolean(ep.watched_at),
      };
    }
    return;
  }

  // No per-episode breakdown returned: fall back to a single summary row.
  const last = String(item?.last_watched ?? "");
  const match = last.match(/S(\d+)E(\d+)/i) || last.match(/^E(\d+)$/i);
  yield {
    ...base,
    season: match ? (match[2] ? Number(match[1]) : 1) : "",
    episode: match ? Number(match[2] ?? match[1]) : "",
    watched_at: item?.last_watched_at ?? "",
  };
}

function toCsv(records) {
  const lines = [HEADERS.join(",")];
  for (const record of records) {
    lines.push(HEADERS.map(key => csvCell(record[key])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

// ---------------------------------------------------------------------------
// Per-episode timestamps (optional enrichment)
// ---------------------------------------------------------------------------

/**
 * `/sync/all-items` only carries `last_watched_at` per show, even with
 * `episode_watched_at=yes`. This pulls real per-episode dates from the public,
 * Cloudflare-cached episode list so each row gets its own `watched_at`.
 */
async function enrichEpisodeDates(records, clientId, ids) {
  const byShow = new Map();
  for (const [index, record] of records.entries()) {
    if (record.type === "movies" || !record.season || !ids.has(record.simkl_id)) continue;
    const list = byShow.get(record.simkl_id) ?? [];
    list.push(index);
    byShow.set(record.simkl_id, list);
  }

  let enriched = 0;
  for (const [simklId, indices] of byShow) {
    const kinds = new Set(indices.map(i => records[i].type));
    const kind = kinds.has("anime") ? "anime" : "tv";
    // Only worth a request when some row lacks its own per-episode timestamp.
    if (indices.every(i => records[i].per_episode_date)) continue;
    try {
      const seasons = await api(`/${kind}/episodes/${simklId}`, {
        clientId,
        query: { extended: "full" },
      });
      // The episode list carries AIR dates, which are wrong as watch dates.
      // Only trust it when the page clearly covers the title's full run; a
      // long-running show is paginated and would mis-match by episode number.
      const listed = (Array.isArray(seasons) ? seasons : []).reduce(
        (total, season) => total + (season.episodes?.length ?? 0),
        0
      );
      if (listed < 40) {
        const dates = new Map();
        for (const season of seasons ?? []) {
          for (const episode of season.episodes ?? []) {
            if (episode.date) dates.set(`${season.number}:${episode.number}`, episode.date);
          }
        }
        for (const index of indices) {
          if (records[index].per_episode_date) continue;
          const date = dates.get(`${records[index].season}:${records[index].episode}`);
          if (date) {
            records[index].watched_at = date;
            enriched += 1;
          }
        }
      }
    } catch {
      // Cached endpoint can 404 for odd ids — keep the title-level timestamp.
    }
    await sleep(150);
  }
  return enriched;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = await loadEnv();
  const clientId = (env.SIMKL_CLIENT_ID || env.VITE_SIMKL_CLIENT_ID || "").trim();
  if (!clientId) {
    throw new Error("Missing SIMKL client id: set SIMKL_CLIENT_ID or VITE_SIMKL_CLIENT_ID.");
  }

  let token = (env.SIMKL_ACCESS_TOKEN || "").trim();
  if (!token) token = await pinAuth(clientId);
  else console.log("Using SIMKL_ACCESS_TOKEN from the environment.");

  const records = [];
  let simklIds = new Set();
  for (const type of TYPES) {
    process.stdout.write(`Fetching ${type}… `);
    const payload = await fetchAllItems(clientId, token, type);
    const items = payload?.[type] ?? [];
    let rows = 0;
    for (const item of items) {
      for (const record of rowsFor(type, item)) {
        records.push(record);
        simklIds.add(record.simkl_id);
        rows += 1;
      }
    }
    console.log(`${items.length} titles → ${rows} rows`);
    await sleep(1100);
  }

  if (records.length === 0) {
    console.warn("\nSIMKL returned no items — nothing to write.");
  }

  process.stdout.write("Resolving per-episode dates… ");
  const enriched = await enrichEpisodeDates(records, clientId, simklIds);
  console.log(`${enriched} episode rows updated`);

  records.sort(
    (a, b) => String(b.watched_at).localeCompare(String(a.watched_at)) || a.title.localeCompare(b.title)
  );

  // UTF-8 BOM so Excel opens accented titles correctly.
  await writeFile(args.out, `\uFEFF${toCsv(records)}`, "utf8");
  const titles = new Set(records.map(r => `${r.type}:${r.simkl_id}`)).size;
  console.log(`\nWrote ${records.length} rows (${titles} titles) → ${args.out}`);
}

main().catch(error => {
  console.error(`\nExport failed: ${error.message}`);
  process.exitCode = 1;
});
