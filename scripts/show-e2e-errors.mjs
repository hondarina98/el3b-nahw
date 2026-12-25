import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync('docs/e2e-report.json', 'utf8'));
function walk(s) {
  for (const suite of s.suites || []) {
    for (const spec of suite.specs || []) {
      for (const t of spec.tests || []) {
        if (t.status !== 'expected') {
          console.log('FAIL:', spec.title, '[' + t.projectName + ']');
          for (const res of t.results || []) {
            for (const e of res.errors || []) {
              console.log('  ', (e.message || '').replace(/\n/g, ' ').slice(0, 700));
            }
          }
        }
      }
    }
    walk(suite);
  }
}
walk(r);
console.log('STATS', JSON.stringify(r.stats));
