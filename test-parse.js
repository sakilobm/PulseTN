const https = require('https');
const fs = require('fs');

const opts = {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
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

// Parse HTML string to extract constituency round data
function parseECIPage(html) {
  const results = [];
  
  // The structure is:
  // <td align='left'>CONSTITUENCY_NAME</td>
  // <td align='right'>CONST_NO</td>
  // ... more tds ...
  // <td align='right'>DONE/TOTAL</td>   ← round column
  // <td align='left'>STATUS_TEXT</td>
  
  // Strategy: find all <tr> that contain a round pattern X/Y
  // The main table rows have: constituency name in first td, round in second-to-last td
  
  // Split by main table rows - look for rows that start with constituency name
  // Pattern: <tr><td align='left'>NAME</td><td align='right'>NUMBER</td>...
  
  const rowRegex = /<tr>\s*<td\s+align='left'\s*>([A-Z][A-Z\s\.\-\/]+?)<\/td>\s*<td\s+align='right'\s*>(\d+)<\/td>[\s\S]*?<td\s+align='right'\s*>(\d+)\/(\d+)<\/td>\s*<td\s+align='left'\s*>([^<]+)<\/td>/gi;
  
  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const name = match[1].trim();
    const constNo = match[2].trim();
    const done = parseInt(match[3]);
    const total = parseInt(match[4]);
    const status = match[5].trim();
    
    // Validate: constituency names are uppercase, total > 0
    if (name && total > 0 && done <= total) {
      results.push({ name, constNo, done, total, status });
    }
  }
  
  return results;
}

https.get('https://results.eci.gov.in/ResultAcGenMay2026/statewiseS221.htm', opts, r => {
  let d = '';
  r.on('data', c => d += c);
  r.on('end', () => {
    const rows = parseECIPage(d);
    console.log('Parsed rows:', rows.length);
    rows.forEach(r => console.log(r));
  });
}).on('error', e => console.error(e.message));
