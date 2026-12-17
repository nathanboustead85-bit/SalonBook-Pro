// A separate marketing artefact must never include preview routes or app assets.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../campaign/public');

test('campaign is separate from both hosting roots and contains only reviewed static assets',()=>{
  for(const config of ['firebase.json','firebase.backend-emulator.json']){
    const {hosting}=require('../'+config);
    const relative=path.relative(path.resolve(__dirname,'..',hosting.public),root);
    assert.ok(relative.startsWith('..'+path.sep));
    assert.ok(!JSON.stringify(hosting).includes('campaign'));
  }
  const assets=fs.readdirSync(root,{withFileTypes:true});
  assert.ok(assets.every(file=>file.isFile()));
  assert.deepEqual(assets.map(file=>file.name).sort(),
    ['chart.jpg','index.html','overview.jpg','share.jpg','signature.css']);
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(html,/<(?:script|base|iframe|form|input|object|embed|video|audio)\b|\son\w+\s*=|®/i);
  assert.match(html,/default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'signature.css'),'utf8'),/@import|url\s*\(/i);
  assert.deepEqual([...html.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),['overview.jpg','chart.jpg']);
  const links=[...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual([...new Set(links)].sort(),
    ['#main','#preview','#pricing','#top','https://www.instagram.com/boustio.uk/']);
});
