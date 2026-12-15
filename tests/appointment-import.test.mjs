import test from 'node:test'
import assert from 'node:assert/strict'
import {availabilityIssues,catalogue,scheduleIssues,mapped,parse,readiness,inspectContacts,contactStage} from '../website/business-setup/import.mjs'

const services=[{name:'Cut',durationMinutes:45}]
const first={name:'Practice Client',email:'test@example.test',phone:'07700900000',
  preferredName:'Pat',notes:'Practice',date:'2030-01-01',start:'10:00',staff:'Alex',service:'Cut'}
const later={...first,email:'TEST@example.test',date:'2030-01-02'}
const check=row=>scheduleIssues([first,row],services)

test('Repeat appointments permit matching identities and omitted optional details',()=>{
  assert.deepEqual(check(later),[])
  assert.deepEqual(check({...later,phone:'',preferredName:'',notes:''}),[])
  assert.deepEqual(check({...first,start:'10:45'}),[])
  assert.deepEqual(check({...first,start:'10:30'}),[{record:2,reason:'Reschedule the staff overlap with record 1'}])
})

test('A service must finish on the appointment date even in a later batch',()=>{
  const reason='Choose a start time that finishes before midnight'
  assert.deepEqual(check({...later,start:'23:00'}),[])
  for(const start of ['23:15','23:45']){
    const rows=Array.from({length:150},(_,i)=>({...first,date:new Date(Date.UTC(2030,0,i+1)).toISOString().slice(0,10)}))
    rows.push({...later,date:'2031-01-01',start})
    assert.deepEqual(scheduleIssues(rows,services),[{record:151,reason}])
  }
})

test('Contact contradictions use fixed guidance and exclude private values',()=>{
  const issues=check({...later,name:'Another',phone:'07700900001',preferredName:'A',notes:'Changed'})
  assert.deepEqual(issues,['name','phone','preferred name','notes'].map(field=>({
    record:2,reason:'Check customer '+field+' against record 1'
  })))
  assert.deepEqual(check({...later,email:'other@example.test'}),[
    {record:2,reason:'Phone belongs to another contact in record 1'}])
})

test('Independent staff and customer conflicts survive either source order',()=>{
  const other={...first,email:'other@example.test',phone:'07700900001',staff:'Sam'}
  const conflict={...first,staff:' sam ',email:'TEST@example.test',start:'10:15'}
  for(const rows of [[first,other],[other,first]]){
    const staff=rows.indexOf(other)+1
    const customer=rows.indexOf(first)+1
    assert.deepEqual(scheduleIssues([...rows,conflict],services),[
      {record:3,reason:'Reschedule the staff overlap with record '+staff},
      {record:3,reason:'Reschedule the customer overlap with record '+customer}
    ])
  }
})

test('A shared conflict is reported once and a separate customer conflict stays visible across batches',()=>{
  const rows=[first,...Array.from({length:249},(_,i)=>({...later,
    date:new Date(Date.UTC(2030,0,i+2)).toISOString().slice(0,10)}))]
  rows.push({...first,staff:'Sam',start:'10:45'})
  assert.deepEqual(scheduleIssues(rows,services),[])
  rows.push({...first,start:'10:30'})
  assert.deepEqual(scheduleIssues(rows,services),[
    {record:252,reason:'Reschedule the staff overlap with record 1'},
    {record:252,reason:'Reschedule the customer overlap with record 251'}
  ])
})

const columns={name:0,email:1,date:2,start:3,service:4,staff:5}
async function appointment(date,start,sep=';',ext='csv'){
  const table=[['Name','Email','Date','Start','Service','Staff'],
    ['Practice','practice@example.test',date,start,'Cut','Alex']]
  const text=table.map(row=>row.join(sep)).join('\r\n')
  return mapped(await parse(new File([text],'practice.'+ext)),columns)[0]
}

test('Excel integral serials and localised times produce the same appointment',async()=>{
  const noon=await appointment('2030-01-01','12:00')
  assert.deepEqual(await appointment('47484.0','0,5'),noon)
  assert.deepEqual(await appointment('47484,00','0.50','\t','tsv'),noon)
  assert.deepEqual(await appointment('"47484,0"','"0,5"',','),noon)
  assert.equal((await appointment('47484','0')).start,'00:00')
  assert.equal((await appointment('47484','0,989583333333333')).start,'23:45')
})

test('fractional dates and ambiguous or sub-minute time values are rejected',async()=>{
  for(const date of ['47484.5','47484,01','47484.0000000000000001','47484,','47484e0'])
    await assert.rejects(appointment(date,'12:00'),{importField:'date',record:1})
  for(const start of ['1','0,','0,5.0','0,5001','0,999999999999999','5e-1'])
    await assert.rejects(appointment('47484',start),{importField:'start time',record:1})
  await assert.rejects(appointment('47484','0,5',','))
  const offGrid=await appointment('47484','0,1')
  assert.equal(readiness([offGrid])[0].reason,'Choose a quarter-hour start')
})

test('the last contact can block every batch before preview without exporting private values',()=>{
  const table=[['Name','Email','Preferred name','Notes'],...Array.from({length:1000},(_,i)=>
    ['Practice','practice'+i+'@example.test','Zoë','Practice note'])]
  const mapping={name:0,email:1,preferredName:2,notes:3}
  const clean=inspectContacts(table,mapping)
  assert.deepEqual(clean.issues,[])
  assert.equal(contactStage(clean.rows,3).length,250)
  table[1000][2]='Private42'
  table[1000][3]='Private 1234-5678 9012'
  for(const skip of [false,true]){
    const {issues,rows}=inspectContacts(table,mapping,skip)
    assert.deepEqual(issues.map(i=>[i.record,i.reason]),[
      [1000,'Invalid preferred name'],[1000,'Remove formulas and long numbers from notes']])
    assert.ok(!JSON.stringify(issues).includes('Private'))
    assert.throws(()=>contactStage(rows,0,skip))
  }
})

test('appointment checks use the same preferred name and note rules as staged contacts',()=>{
  assert.deepEqual(readiness([{...first,preferredName:'É'.repeat(60),notes:'Plan 12345678901'}]),[])
  for(const notes of ['@private','123456789012','two\nlines','x'.repeat(301)]){
    const issues=readiness([first,{...later,notes,preferredName:'É'.repeat(61)}])
    assert.deepEqual(issues.map(i=>i.record),[2,2])
    assert.ok(!JSON.stringify(issues).includes(notes))
  }
})

test('catalogue imports explicit GBP amounts and whole duration units without rounding',async()=>{
  const file=new File(['Service;Duration;Price;Staff\r\nCut;1 hr 30 mins;£32.50;Pat\r\nColour;2 hours;GBP 1,200.00;Alex\r\nTrim;45 minutes;15.5 GBP;Sam'],'menu.csv')
  const table=await parse(file)
  const rows=catalogue(table,{service:0,duration:1,price:2,staff:3})
  assert.deepEqual(rows.map(r=>[r.duration,r.price]),[['90','32.50'],['120','1200.00'],['45','15.5']])
  assert.equal(table[1][2],'£32.50')
})

test('catalogue leaves ambiguous formats for server validation',()=>{
  const columns={service:0,duration:1,price:2,staff:3}
  for(const [duration,price] of [['1:30','£3,25'],['1h 65m','10 USD'],['1.5 hours','£3.255'],
    ['1h 5','£3,000,0'],['-5m','£-8'],['30 seconds','€50'],['60mins extra','£3 GBP']]){
    assert.deepEqual(catalogue([Object.keys(columns),['Cut',duration,price,'Pat']],columns),
      [{service:'Cut',duration,price,staff:'Pat'}])
  }
})

test('written English month names require a matching day or month first choice',async()=>{
  async function read(value,format){
    const csv='Name,Email,Date,Start,Service,Staff\nPractice,practice@example.test,"'+value+'",10:15,Cut,Alex'
    return mapped(await parse(new File([csv],'practice.csv')),columns,format)[0].date
  }
  for(const [name,number] of ['Jan','February','Mar','April','May','Jun','July','August','Sept','October','Nov','December'].map((month,i)=>[month,String(i+1).padStart(2,'0')])){
    const iso='2030-'+number+'-05'
    assert.equal(await read('5 '+name+' 2030','dmy'),iso)
    assert.equal(await read(name.toUpperCase()+' 05, 2030','mdy'),iso)
  }
  assert.equal(await read('29 Feb 2032','dmy'),'2032-02-29')
  for(const [value,format] of [['5 Jan 2030','iso'],['Jan 5 2030','dmy'],['5 January 2030','mdy']])
    await assert.rejects(read(value,format),{importField:'date format',record:1})
  for(const value of ['29 Feb 2030','31 Apr 2030','10 Xyz 2030','1 Jan 30','3 Jan 2030 12:34'])
    await assert.rejects(read(value,'dmy'),{importField:'date',record:1})
})

test('later appointment batches cannot supply approval state or unverifiable corrections',()=>{
  const slug='synthetic-business'
  const reply={slug,synthetic:true,issues:[]}
  const issue={row:3,related:2,issue:'Duplicate appointment'}
  const read=(data,count=2)=>availabilityIssues(data,slug,count)
  assert.deepEqual(read(reply),[])
  assert.deepEqual(read({...reply,issues:[issue]}),[issue])
  for(const data of [null,{...reply,token:'unexpected'},{...reply,approved:true},
    {...reply,slug:'other'},{...reply,synthetic:'true'},{...reply,issues:null},
    {...reply,issues:[issue,issue]}])assert.throws(()=>read(data))
  for(const value of [null,{...issue,row:4},{...issue,row:'3'},{...issue,related:1},
    {...issue,related:3},{...issue,issue:' '},{...issue,notes:'private'}])
    assert.throws(()=>read({...reply,issues:[value]}))
  for(const size of [0,151,2.5])assert.throws(()=>read(reply,size))
})
