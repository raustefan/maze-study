// Vercel serverless function: POST /api/upload saves one CSV of a session in the private data repo.
//
// Body (JSON): { studyCode, participant, session, kind, csv | pdf }
//   kind "pointing" | "path" | "meta" | "questionnaire" | "debrief"
//                    -> results/{participant}_{session}_{kind}.csv (created or replaced)
//   kind "consent"   -> consent/{participant}_{session}_consent.pdf; pdf: the file, base64
//   kind "withdraw"  -> deletes every file of this participant and session (consent form included)
//   kind "check"     -> only checks the study code (start screen), no csv
//
// Environment variables (Vercel project settings):
//   GITHUB_TOKEN   fine-grained token: only the data repo, Contents read and write
//   GITHUB_REPO    owner/name of the data repo
//   STUDY_CODE     shared code participants enter (filters casual traffic, not real security)
//   GITHUB_BRANCH  optional, default: the repo's default branch
//
// No dependencies: plain fetch (Node 18+). Never sends the token or GitHub's answer back to the browser.
import { timingSafeEqual } from 'node:crypto';

export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_PDF_BYTES = 1024 * 1024;
// Self-made code (2 letters, day of birth, 2 letters: MU29NA); the older P07 and pilot IDs still work.
export const PARTICIPANT = /^([A-Z]{2}(0[1-9]|[12]\d|3[01])[A-Z]{2}|P\d{2,3}|pilot\d{0,2})$/;
export const SESSION = /^\d{8}-\d{6}$/;
export const HEADERS = {
  pointing: 'participant,trial,mode,question,point,landmark,landmark_name,target_x,target_y,start_heading,x,y,'
    + 'pointed,correct,error,abs_error,rt,time_since_drop,certainty,certainty_rt,visible_landmarks',
  path: 'participant,trial,mode,time,phase,point,x,y,heading,explored,event',
  meta: 'participant,session,trial,mode,fps_mean,fps_low,frames,window_w,window_h,screen_w,screen_h,'
    + 'pixel_ratio,pointer,browser,os,landmarks',
  questionnaire: `participant,session,language,age,gender,profession,${
    Array.from({ length: 15 }, (_, i) => `sbsod_${i + 1}`).join(',')},sbsod_answered,sbsod_score`,
  debrief: 'participant,session,trial,mode,layout_difficulty,pointing_difficulty,confidence,strategies,comments',
};

const API = 'https://api.github.com';

function sameCode(given, expected) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checks the request. Returns null if it is fine, otherwise [status, message]. */
export function validate(body, env) {
  if (!body || typeof body !== 'object') return [400, 'expected a JSON body'];
  const { studyCode, participant, session, kind, csv, pdf } = body;
  if (!env.STUDY_CODE || !sameCode(studyCode, env.STUDY_CODE)) return [403, 'wrong study code'];
  if (kind === 'check') return null;
  if (typeof participant !== 'string' || !PARTICIPANT.test(participant)) return [400, 'bad participant ID'];
  if (typeof session !== 'string' || !SESSION.test(session)) return [400, 'bad session'];
  if (kind === 'withdraw') return null;
  if (kind === 'consent') {
    if (typeof pdf !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(pdf)) return [400, 'pdf missing'];
    if (pdf.length * 0.75 > MAX_PDF_BYTES) return [413, 'pdf too large'];
    if (!Buffer.from(pdf.slice(0, 8), 'base64').toString('latin1').startsWith('%PDF-')) return [400, 'not a pdf'];
    return null;
  }
  if (!Object.hasOwn(HEADERS, kind)) return [400, 'bad kind'];
  if (typeof csv !== 'string') return [400, 'csv missing'];
  if (Buffer.byteLength(csv, 'utf8') > MAX_CSV_BYTES) return [413, 'csv too large'];
  const lines = csv.split(/\r?\n/).filter((l) => l !== '');
  if (lines[0] !== HEADERS[kind]) return [400, 'unexpected csv header'];
  // Every row belongs to this participant (the first column), so one ID can't write into another's file.
  if (lines.slice(1).some((l) => l.split(',', 1)[0] !== participant)) return [400, 'rows of another participant'];
  return null;
}

async function github(fetchImpl, env, method, path, body) {
  return fetchImpl(`${API}/repos/${env.GITHUB_REPO}/contents/${path}`
    + (method === 'GET' && env.GITHUB_BRANCH ? `?ref=${encodeURIComponent(env.GITHUB_BRANCH)}` : ''), {
    method,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      // "object": returns the sha also for files over 1 MB (content left empty).
      Accept: 'application/vnd.github.object+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'maze-study-upload',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** Creates or replaces the file. Returns [status, json]. */
export async function save(body, env, fetchImpl = fetch) {
  const { participant, session, kind, csv, pdf } = body;
  const consent = kind === 'consent';
  const path = consent ? `consent/${participant}_${session}_consent.pdf` : `results/${participant}_${session}_${kind}.csv`;
  const content = consent ? pdf : Buffer.from(csv, 'utf8').toString('base64');
  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await github(fetchImpl, env, 'GET', path);
    let sha;
    if (existing.status === 200) sha = (await existing.json()).sha;
    else if (existing.status !== 404) {
      console.error(`GitHub GET ${path}: ${existing.status}`);
      return [502, { ok: false, error: 'storage unavailable' }];
    }
    const put = await github(fetchImpl, env, 'PUT', path, {
      message: `${participant} ${session} ${kind}`,
      content,
      ...(sha ? { sha } : {}),
      ...(env.GITHUB_BRANCH ? { branch: env.GITHUB_BRANCH } : {}),
    });
    if (put.status === 200 || put.status === 201) return [200, { ok: true, path }];
    // 409: the file changed in between; 422: it was created in between (sha now needed). Try once more.
    if ((put.status === 409 || put.status === 422) && attempt === 0) continue;
    console.error(`GitHub PUT ${path}: ${put.status}`);
    return [502, { ok: false, error: 'storage unavailable' }];
  }
  return [502, { ok: false, error: 'storage unavailable' }];
}

/** Paths of every file one session can have. */
export function sessionPaths(participant, session) {
  return [...Object.keys(HEADERS).map((kind) => `results/${participant}_${session}_${kind}.csv`),
    `consent/${participant}_${session}_consent.pdf`];
}

/** Withdrawal: deletes all files of the session. Returns [status, json]. */
export async function remove(body, env, fetchImpl = fetch) {
  const { participant, session } = body;
  const deleted = [];
  for (const path of sessionPaths(participant, session)) {
    const existing = await github(fetchImpl, env, 'GET', path);
    if (existing.status === 404) continue;
    if (existing.status !== 200) {
      console.error(`GitHub GET ${path}: ${existing.status}`);
      return [502, { ok: false, error: 'storage unavailable' }];
    }
    const { sha } = await existing.json();
    const del = await github(fetchImpl, env, 'DELETE', path, {
      message: `${participant} ${session} withdrawn`,
      sha,
      ...(env.GITHUB_BRANCH ? { branch: env.GITHUB_BRANCH } : {}),
    });
    if (del.status !== 200) {
      console.error(`GitHub DELETE ${path}: ${del.status}`);
      return [502, { ok: false, error: 'storage unavailable' }];
    }
    deleted.push(path);
  }
  return [200, { ok: true, deleted }];
}

export async function handleUpload(method, rawBody, env, fetchImpl = fetch) {
  if (method !== 'POST') return [405, { ok: false, error: 'POST only' }];
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !env.STUDY_CODE) {
    console.error('upload: GITHUB_TOKEN, GITHUB_REPO or STUDY_CODE not set');
    return [500, { ok: false, error: 'server not configured' }];
  }
  let body = rawBody;
  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    try {
      body = JSON.parse(String(body));
    } catch {
      return [400, { ok: false, error: 'invalid JSON' }];
    }
  }
  const problem = validate(body, env);
  if (problem) return [problem[0], { ok: false, error: problem[1] }];
  if (body.kind === 'check') return [200, { ok: true }];
  try {
    return await (body.kind === 'withdraw' ? remove : save)(body, env, fetchImpl);
  } catch (error) {
    console.error('upload failed:', error?.message);
    return [502, { ok: false, error: 'storage unavailable' }];
  }
}

export default async function handler(req, res) {
  let body;
  try {
    body = req.body; // Vercel parses JSON lazily and throws here on invalid JSON
  } catch {
    body = '{invalid';
  }
  const [status, json] = await handleUpload(req.method, body, process.env);
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(json);
}
