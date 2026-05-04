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
  console.log('Status:', r.statusCode);
  let d = '';
  r.on('data', c => d += c);
  r.on('end', () => {
    console.log('Body length:', d.length);
    console.log('First 1000 chars:', d.slice(0, 1000));
    
    // Try to find table rows
    const rows = d.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    console.log('\nTotal TR count:', rows.length);
    let found = 0;
    rows.forEach(row => {
      const text = row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (found < 5 && row.includes('<td') && text.length > 20) {
        console.log('ROW:', text.slice(0, 300));
        found++;
      }
    });
  });
}).on('error', e => console.error(e.message));
