const https = require('https');
const BASE = 'https://results.eci.gov.in/ResultAcGenMay2026/statewiseS22';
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

function fetchUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    https.get(targetUrl, FETCH_OPTS, (res) => {
      let data = ''; res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });
}

async function run() {
  let totalRowsRegex1 = 0;
  let totalRowsRegex2 = 0;

  for (let i = 1; i <= 15; i++) {
    const { status, body } = await fetchUrl(BASE + i + '.htm');
    if (status === 200) {
      // Regex 1: The simple one that finds ALL constituencies regardless of round format
      const match1 = body.match(/<tr>\s*<td\s+align='left'\s*>([A-Z][A-Z\s\.\-\/]+?)<\/td>\s*<td\s+align='right'\s*>(\d+)<\/td>/gi) || [];
      totalRowsRegex1 += match1.length;

      // Regex 2: The full proxy-server regex
      const rowRegex = /<tr>\s*<td\s+align='left'\s*>([A-Z][A-Z\s\.\-\/]+?)<\/td>\s*<td\s+align='right'\s*>(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>[\s\S]*?<td\s+align='left'\s*>([^<]+)<\/td>[\s\S]*?<td\s+align='right'\s*>(\d+)\/(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>/gi;
      let m;
      let matchedNames = new Set();
      while ((m = rowRegex.exec(body)) !== null) {
        matchedNames.add(m[1].trim());
      }
      totalRowsRegex2 += matchedNames.size;

      console.log(`Page ${i} -> Simple Match: ${match1.length}, Full Match: ${matchedNames.size}`);
    } else {
      console.log(`Page ${i} -> HTTP ${status}`);
    }
    await new Promise(r => setTimeout(r, 300));
  }

  console.log('Total Simple Match:', totalRowsRegex1);
  console.log('Total Full Match:', totalRowsRegex2);
}
run();
