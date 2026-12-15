import test from 'node:test'
import assert from 'node:assert/strict'
import {scheduleIssues} from '../website/business-setup/import.mjs'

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
