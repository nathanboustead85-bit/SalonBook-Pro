'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {report}=require('./financial-report.cjs');
const expense=(day,amount,voided=false)=>({day,amount,voided,category:'Rent'});
const order=(day,cost)=>({status:'fulfilled',resolvedAt:Date.parse(day+'T12:00Z'),total:800,
  lines:[{id:'x',name:'Sample',quantity:2,price:400}],costs:{p_x:cost}});

test('expense-only dates align across UK clock change and omit voids',()=>{
  const {comparison:c}=report([],[],'2026-03-28','2026-03-30',[
    expense('2026-03-24',999),expense('2026-03-25',60),expense('2026-03-26',30),
    expense('2026-03-28',80),expense('2026-03-29',90,true),expense('2026-03-30',10)]);
  assert.deepEqual(c.expenseTrend.map(r=>[r.amount,r.prior,r.difference,r.percent]),
    [[80,60,20,33.3],[0,30,-30,-100],[10,0,10,null]]);
  assert.deepEqual(c.profitDrivers,{income:0,cost:0,expenses:0,beforeVat:0});
});

test('short last interval includes final day and reconciles to pre-VAT change',()=>{
  const {comparison:c}=report([order('2026-10-31',100)],[],'2026-10-23','2026-10-31',
    [expense('2026-10-22',100),expense('2026-10-31',150)]);
  assert.equal(c.expenseTrend.length,5);
  assert.deepEqual(c.expenseTrend.at(-1),{from:'2026-10-31',to:'2026-10-31',
    priorFrom:'2026-10-22',priorTo:'2026-10-22',amount:150,prior:100,difference:50,percent:50});
  assert.deepEqual(c.profitDrivers,{income:800,cost:-200,expenses:-50,beforeVat:550});
});

test('missing cost in either period prevents a profit claim',()=>{
  for(const day of ['2026-01-01','2026-01-02']){
    const {profitDrivers:d}=report([order(day)],[],'2026-01-02','2026-01-02').comparison;
    assert.equal(d.cost,null);
    assert.equal(d.beforeVat,null);
  }
  assert.equal(report([],[],'','').comparison,undefined);
});

test('owner comparison emits signed CSV amounts and accessible spending meters',()=>{
  const html=require('node:fs').readFileSync(__dirname+'/../website/business-setup/index.html','utf8');
  const source=html.slice(html.indexOf('  if(data.comparison){'),html.indexOf("  heading('Practice VAT estimate'"));
  const nodes=[];
  function element(tag){
    const node={tag,append(){},setAttribute(k,v){this[k]=v;}};
    nodes.push(node);
    return node;
  }
  const rows=[];
  const data=report([order('2026-01-02')],[],'2026-01-02','2026-01-02',[expense('2026-01-02',555)]);
  require('node:vm').runInNewContext(source,{data,rows,document:{createElement:element},
    $:()=>element('div'),pounds:n=>n==null?'Unavailable':String(n/100)});
  assert.equal(rows.find(row=>row[0]==='Total profit change')[1],'');
  assert.equal(rows.find(row=>row[0]==='Operating expense effect')[1],-5.55);
  assert.equal(rows.at(-1)[6],5.55);
  assert.equal(rows.at(-1)[7],'');
  assert.ok(nodes.some(n=>n.tag==='meter'&&n.value===555&&n['aria-label'].includes('5.55')));
});

test('expense comparisons round exact half tenths away from zero',()=>{
  for(const sign of [-1,1]){
    const data=report([],[],'2026-02-02','2026-02-02',[
      expense('2026-02-01',2000),expense('2026-02-02',2000+sign*3)]);
    assert.equal(data.comparison.expenseTrend[0].percent,sign*0.2);
    assert.equal(data.comparison.changes.find(c=>c.key==='expenses').percent,sign*0.2);
  }
});

test('profit margin rounds once at two places and missing costs stay unknown',()=>{
  const day='2026-02-02';
  for(const cost of [19799,20201,undefined]){
    const sale={...order(day,cost),total:20000,lines:[{id:'x',name:'Sample',quantity:1,price:20000}]};
    const data=report([sale],[],day,day,[],'none');
    const margin=cost===undefined?null:cost===19799?1.01:-1.01;
    assert.equal(data.performance.shopMargin,margin);
    assert.equal(data.performance.netMargin,margin);
    assert.doesNotThrow(()=>JSON.stringify(data));
  }
});
