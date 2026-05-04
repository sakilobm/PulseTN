/**
 * ECI Local Proxy + API Server
 * Run: node proxy-server.js
 * Dashboard: http://localhost:3000
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 3000;
const BASE = 'https://results.eci.gov.in/ResultAcGenMay2026/statewiseS22';
const TOTAL_PAGES = 15;

const FETCH_OPTS = {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'Referer': 'https://results.eci.gov.in/',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
    'Upgrade-Insecure-Requests': '1',
  }
};

// ── FETCH ────────────────────────────────────────────────────────────────────
function fetchUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    https.get(targetUrl, FETCH_OPTS, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });
}

// ── PARSE ────────────────────────────────────────────────────────────────────
function parseECIPage(html) {
  const results = [];

  // Row structure:
  // <tr><td align='left'>CONSTITUENCY</td><td align='right'>CONST_NO</td>
  //   ...nested tables for candidates/parties...
  //   <td align='right'>DONE/TOTAL</td>
  //   <td align='left'>STATUS</td></tr>

  const rowRegex = /<tr>\s*<td\s+align='left'\s*>([A-Z][A-Z\s\.\-\/]+?)<\/td>\s*<td\s+align='right'\s*>(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>[\s\S]*?<td\s+align='left'\s*>([^<]+)<\/td>[\s\S]*?<td\s+align='right'\s*>(\d+)\/(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>/gi;

  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const name    = match[1].trim();
    const constNo = match[2].trim();
    const cand    = match[3].trim();
    const party   = match[4].trim();
    const done    = parseInt(match[5]);
    const total   = parseInt(match[6]);
    const status  = match[7].trim();

    if (name && total > 0 && done <= total) {
      results.push({ name, constNo: parseInt(constNo), cand, party, done, total, status });
    }
  }

  return results;
}

// ── ALL DATA (cached) ─────────────────────────────────────────────────────────
let cachedData = null;
let lastFetch  = 0;
const CACHE_TTL = 30 * 1000; // 30s

async function getAllData() {
  const now = Date.now();
  if (cachedData && (now - lastFetch) < CACHE_TTL) {
    console.log('[CACHE] Serving cached data');
    return cachedData;
  }

  console.log('[FETCH] Fetching all', TOTAL_PAGES, 'pages from ECI…');
  const rows = [];
  const errors = [];

  // Fetch pages sequentially with a small delay to avoid ECI throttling
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  for (let i = 1; i <= TOTAL_PAGES; i++) {
    const u = `${BASE}${i}.htm`;
    try {
      const { status, body } = await fetchUrl(u);
      if (status === 200) {
        const pageRows = parseECIPage(body);
        console.log(`  Page ${i}: ${pageRows.length} constituencies`);
        rows.push(...pageRows);
      } else if (status === 404) {
        console.log(`  Page ${i}: No more pages found (404)`);
        break; 
      } else {
        console.warn(`  Page ${i}: HTTP ${status}`);
        errors.push(i);
      }
    } catch (e) {
      console.error(`  Page ${i} error:`, e.message);
      errors.push(i);
    }
    if (i < TOTAL_PAGES) await sleep(300); // 300ms between requests
  }

  // Deduplicate by constituency number (some have same name, e.g. TIRUPPATTUR)
  const seen = new Set();
  const unique = rows.filter(r => {
    if (seen.has(r.constNo)) return false;
    seen.add(r.constNo);
    return true;
  });

  // Merge with master list of 234 to ensure we show everything
  let finalRows = [...unique];
  try {
    const masterPath = path.join(__dirname, 'constituencies.json');
    if (fs.existsSync(masterPath)) {
      const master = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
      const liveIds = new Set(unique.map(r => r.constNo));
      
      Object.keys(master).forEach(idStr => {
        const id = parseInt(idStr);
        if (!liveIds.has(id)) {
          finalRows.push({
            name: master[idStr],
            constNo: id,
            cand: 'Waiting...',
            party: 'Not Started',
            done: 0,
            total: 24, // Placeholder total rounds
            status: 'Not Yet Started'
          });
        }
      });
    }
  } catch (e) {
    console.error('[MASTER] Error merging master list:', e.message);
  }

  // Sort by constituency number
  finalRows.sort((a, b) => a.constNo - b.constNo);

  console.log(`[FETCH] Done. Total constituencies: ${finalRows.length}, errors: ${errors.length}`);

  cachedData = { rows: finalRows, errors, fetchedAt: new Date().toISOString() };
  lastFetch  = now;
  return cachedData;
}

// ── HTTP SERVER ──────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const parsed  = url.parse(req.url, true);
  const pathname = parsed.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');

  // Serve dashboard
  if (pathname === '/' || pathname === '/dashboard.html') {
    try {
      const html = fs.readFileSync(path.join(__dirname, 'dashboard.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch {
      res.writeHead(404); res.end('dashboard.html not found');
    }
    return;
  }

  // JSON API endpoint
  if (pathname === '/api/rounds') {
    try {
      const data = await getAllData();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    } catch (e) {
      res.writeHead(500);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  res.writeHead(404); res.end('Not found');
});

server.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║   ECI Live Round Tracker - Proxy Server  ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log(`\n✅ Running at http://localhost:${PORT}`);
  console.log(`   📊 Dashboard  →  http://localhost:${PORT}/`);
  console.log(`   📡 API        →  http://localhost:${PORT}/api/rounds\n`);
});
