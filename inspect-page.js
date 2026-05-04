const https = require('https');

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

https.get('https://results.eci.gov.in/ResultAcGenMay2026/statewiseS221.htm', opts, r => {
  let d = '';
  r.on('data', c => d += c);
  r.on('end', () => {
    // Find ALL table headers
    const ths = d.match(/<th[^>]*>[\s\S]*?<\/th>/gi) || [];
    console.log('=== TABLE HEADERS ===');
    ths.forEach((th, i) => {
      const text = th.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      console.log(`TH[${i}]: ${text}`);
    });

    // Print ALL rows (full HTML for first 3 data rows)
    const rows = d.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    console.log('\n=== FULL ROWS (first 3 data rows) ===');
    let found = 0;
    rows.forEach((row, ri) => {
      const tds = row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || [];
      if (found < 3 && tds.length >= 3) {
        console.log(`\n--- Row ${ri} (${tds.length} cells) ---`);
        tds.forEach((td, i) => {
          const text = td.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          console.log(`  TD[${i}]: ${text.slice(0, 150)}`);
        });
        found++;
      }
    });

    // Look for X/Y patterns (rounds)
    const roundPattern = /(\d+)\s*\/\s*(\d+)/g;
    const roundMatches = [];
    let m;
    while ((m = roundPattern.exec(d)) !== null) {
      roundMatches.push({ val: m[0], d: parseInt(m[1]), t: parseInt(m[2]) });
    }
    console.log('\n=== ROUND PATTERNS FOUND (X/Y) ===');
    console.log('Count:', roundMatches.length);
    console.log('First 10:', roundMatches.slice(0, 10));

    // Save full HTML for inspection
    require('fs').writeFileSync('page1.html', d, 'utf8');
    console.log('\nSaved full HTML to page1.html');
  });
}).on('error', e => console.error(e.message));
