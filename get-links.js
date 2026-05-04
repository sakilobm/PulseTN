const fs = require('fs');
const html = fs.readFileSync('page1.html', 'utf8');
const links = html.match(/href=['"]([^'"]+)['"]/g) || [];
const stateLinks = links.filter(l => l.includes('state'));
console.log(stateLinks);
