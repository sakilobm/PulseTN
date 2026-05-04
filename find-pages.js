const https = require('https');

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

function fetchUrl(u) {
  return new Promise((resolve, reject) => {
    https.get(u, FETCH_OPTS, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => resolve({ status: r.statusCode, body: d }));
    }).on('error', reject);
  });
}

function parseECIPage(html) {
  const results = [];
  const rowRegex = /<tr>\s*<td\s+align='left'\s*>([A-Z][A-Z\s\.\-\/]+?)<\/td>\s*<td\s+align='right'\s*>(\d+)<\/td>[\s\S]*?<td\s+align='right'\s*>(\d+)\/(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>/gi;
  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const name = match[1].trim();
    const constNo = parseInt(match[2]);
    const done = parseInt(match[3]);
    const total = parseInt(match[4]);
    const status = match[5].trim();
    if (name && total > 0 && done <= total) results.push({ name, constNo, done, total, status });
  }
  return results;
}

// Extract ALL pagination links from a page
function extractPageLinks(html) {
  const matches = html.match(/statewiseS221\d*\.htm/g) || [];
  return [...new Set(matches)];
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = 'https://results.eci.gov.in/ResultAcGenMay2026/';

async function run() {
  console.log('Step 1: Get all page links from page 1...');
  const { body: page1 } = await fetchUrl(`${BASE}statewiseS221.htm`);
  const links = extractPageLinks(page1);
  console.log('All pagination links:', links);
  
  console.log('\nStep 2: Fetch each page...');
  const allRows = [];
  
  // Always include page 1 (already fetched)
  const page1Rows = parseECIPage(page1);
  console.log(`  statewiseS221.htm: ${page1Rows.length} constituencies`);
  allRows.push(...page1Rows);
  
  // Fetch remaining pages
  const otherLinks = links.filter(l => l !== 'statewiseS221.htm');
  for (const link of otherLinks) {
    await sleep(300);
    try {
      const { status, body } = await fetchUrl(`${BASE}${link}`);
      if (status === 200) {
        const rows = parseECIPage(body);
        console.log(`  ${link}: ${rows.length} constituencies`);
        allRows.push(...rows);
      } else {
        console.log(`  ${link}: HTTP ${status}`);
      }
    } catch(e) {
      console.log(`  ${link}: ERROR ${e.message}`);
    }
  }
  
  // Deduplicate
  const seen = new Set();
  const unique = allRows.filter(r => {
    if (seen.has(r.name)) return false;
    seen.add(r.name);
    return true;
  });
  unique.sort((a,b) => a.constNo - b.constNo);
  
  console.log(`\nTotal unique constituencies: ${unique.length}`);
  console.log('Sample (first 5):', unique.slice(0,5).map(r => `${r.constNo}. ${r.name}: ${r.done}/${r.total}`));
  
  // Stats
  const done = unique.filter(r => r.done === r.total).length;
  const prog = unique.filter(r => r.done > 0 && r.done < r.total).length;
  const wait = unique.filter(r => r.done === 0).length;
  const totalRoundsDone = unique.reduce((s,r) => s+r.done, 0);
  const totalRoundsAll  = unique.reduce((s,r) => s+r.total, 0);
  
  console.log('\n=== STATS ===');
  console.log(`Total constituencies: ${unique.length}`);
  console.log(`Complete: ${done} (${(done/unique.length*100).toFixed(1)}%)`);
  console.log(`In Progress: ${prog} (${(prog/unique.length*100).toFixed(1)}%)`);
  console.log(`Not Started: ${wait} (${(wait/unique.length*100).toFixed(1)}%)`);
  console.log(`Rounds Done: ${totalRoundsDone} / ${totalRoundsAll} (${(totalRoundsDone/totalRoundsAll*100).toFixed(1)}%)`);
  
  // Save the discovered links
  const fs = require('fs');
  fs.writeFileSync('page-links.json', JSON.stringify({ links, baseUrl: BASE }, null, 2));
  console.log('\nSaved page-links.json');
}

run().catch(console.error);
