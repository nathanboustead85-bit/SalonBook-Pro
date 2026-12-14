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
