import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,columnSuggestions} from '../website/business-setup/import.mjs'

const read=(bytes,ext='csv')=>parse(new File([bytes],'practice.'+ext))
const utf16=(s,be=false)=>{
  const bytes=Buffer.from('\ufeff'+s,'utf16le')
  return be?bytes.swap16():bytes
}
const csv='Name,Email\r\n"Zoë, 李",practice@example.test'
for(const be of [false,true]){
  test('Unicode CSV and TSV match UTF-8, big endian '+be,async()=>{
    const expected=await read(csv)
    for(const text of [csv,csv.replaceAll(',', ';').replace('Zoë;', 'Zoë,')])
      assert.deepEqual(await read(utf16(text,be)),expected)
    const table=await read(utf16('Name\tEmail\r\nZoë 🌿\tpractice@example.test',be),'TSV')
    assert.equal(table[1][0],'Zoë 🌿')
    assert.deepEqual(columnSuggestions(table[0]),columnSuggestions(expected[0]))
  })
  test('Encoded formulas remain blocked, big endian '+be,async()=>{
    for(const prefix of ['=','+','-','@'])
      await assert.rejects(read(utf16('Name,Email\n"  '+prefix+'1",practice@example.test',be)))
  })
}
test('Reject malformed text, unmarked UTF-16, nulls and oversized files',async()=>{
  for(const bytes of [Buffer.from(csv,'utf16le'),utf16(csv).subarray(0,-1),
    utf16(csv+'\ud800'),Buffer.from(csv+'\0'),Buffer.concat([Buffer.from(csv),Buffer.from([255])]),
    Buffer.alloc(1048577)])await assert.rejects(read(bytes))
  assert.deepEqual(await read('\ufeff'+csv),await read(csv))
})

test('Excel separator declarations leave the real header and quoted values intact',async()=>{
  const expected=await read(csv)
  for(const sep of [',',';']){
    const body='Name'+sep+'Email\r\n"Zoë, 李"'+sep+'practice@example.test'
    for(const eol of ['\r\n','\n','\r']){
      const text='SeP='+sep+eol+body
      for(const data of [text,'\ufeff'+text,utf16(text),utf16(text,true)])
        assert.deepEqual(await read(data),expected)
    }
  }
  assert.deepEqual(await read('sep=,Email\nA,a@example.test'),[['sep=','Email'],['A','a@example.test']])
})

test('declared CSV dialect cannot override TSV or bypass header and cell checks',async()=>{
  for(const text of ['sep=;\n'+csv,'sep=,\nName;Email\nA;a@example.test',
    'sep=|\nName|Email\nA|a@example.test','sep=,\nsep=,\n'+csv,
    'sep=;\nName;Email\n"  =1";practice@example.test','sep=,\nName,Email\nA,a,b',
    'sep=;\nName\nA','sep=;\n'+Array(34).fill('Name').join(';')+'\nA;B'])
    await assert.rejects(read(text))
  await assert.rejects(read('sep=,\n'+csv,'tsv'))
})

test('separator declarations do not consume a contact or increase the import limit',async()=>{
  const table='sep=;\nName;Email\n'+'A;a@example.test\n'.repeat(1000)
  assert.equal((await read(table)).length,1001)
  await assert.rejects(read(table+'B;b@example.test'))
})
