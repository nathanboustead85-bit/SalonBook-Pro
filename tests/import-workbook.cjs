'use strict'
const assert=require('node:assert/strict')
const {crc32}=require('node:zlib')
const {chromium}=require('playwright')
const path=require('node:path')

// Minimal uncompressed XLSX parts, including real CRCs. No customer files.
function archive(parts){
  const files=[],directory=[]
  let offset=0
  for(const [name,xml] of Object.entries(parts)){
    const data=Buffer.from(xml),filename=Buffer.from(name)
    const local=Buffer.alloc(30),central=Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(20,4)
    local.writeUInt32LE(crc32(data),14)
    local.writeUInt32LE(data.length,18)
    local.writeUInt32LE(data.length,22)
    local.writeUInt16LE(filename.length,26)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt16LE(20,4)
    local.copy(central,6,4)
    central.writeUInt32LE(offset,42)
    files.push(local,filename,data)
    directory.push(central,filename)
    offset+=local.length+filename.length+data.length
  }
  const end=Buffer.alloc(22),index=Buffer.concat(directory)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(files.length/3,8)
  end.writeUInt16LE(files.length/3,10)
  end.writeUInt32LE(index.length,12)
  end.writeUInt32LE(offset,16)
  return Buffer.concat([...files,index,end]).toString('base64')
}

function fixture(value,settings='',name='Zoë'){
  return archive({
    'xl/workbook.xml':'<workbook>'+settings+'<sheets><sheet name="Practice"/></sheets></workbook>',
    'xl/sharedStrings.xml':'<sst><si><t>Name</t></si><si><r><t>'+name+'</t></r><r><t> 李</t></r><rPh><t>guide</t></rPh></si></sst>',
    'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Date</t></is></c></row>'+
      '<row><c r="A2" t="s">'+value+'</c><c r="B2"><v>47484</v></c></row></sheetData></worksheet>'
  })
}

async function test(){
  const browser=await chromium.launch({executablePath:process.env.IMPORT_CHROMIUM})
  try{
    const page=await browser.newPage()
    await page.route('**/*',route=>{
      if(route.request().url()==='http://127.0.0.1:5000/import.mjs')
        return route.fulfill({path:path.join(__dirname,'../website/business-setup/import.mjs'),contentType:'text/javascript'})
      return route.fulfill({body:'<!doctype html>',contentType:'text/html'})
    })
    await page.goto('http://127.0.0.1:5000/')
    const read=encoded=>page.evaluate(async data=>{
      const {parse}=await import('/import.mjs')
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      try{return await parse(new File([bytes],'practice.xlsx'))}
      catch(error){return error.message}
    },encoded)
    const valid='<v>1</v>'
    for(const setting of ['','<workbookPr date1904="0"/>','<workbookPr date1904="false"/>'])
      assert.deepEqual(await read(fixture(valid,setting)),[['Name','Date'],['Zoë 李','47484']])
    const preview=await page.evaluate(async table=>{
      const {mapped}=await import('/import.mjs')
      return mapped([table[0].concat('Email','Start','Service','Staff'),
        table[1].concat('practice@example.test','0.5','Cut','Alex')],
        {name:0,date:1,email:2,start:3,service:4,staff:5})[0]
    },await read(fixture(valid)))
    assert.equal(preview.date,'2030-01-01')
    assert.equal(preview.start,'12:00')
    assert.equal(preview.name,'Zoë 李')
    for(const value of ['','<v/>','<v> </v>','<v>2</v>','<v>-1</v>','<v>1e0</v>',
      '<v>0x1</v>',valid+valid,valid+'<is><t>Other</t></is>','<f>1</f>'+valid])
      assert.equal(await read(fixture(value)),'Invalid or unsupported file')
    for(const epoch of ['1','true',' true ','unknown'])
      assert.equal(await read(fixture(valid,'<workbookPr date1904="'+epoch+'"/>')),'Invalid or unsupported file')
    assert.equal(await read(fixture(valid,'','=1+1')),'Invalid or unsupported file')
    // A cell's row address must agree with its neighbours and the optional row number.
    const row=(n,a,b)=>'<row'+(n===null?'':' r="'+n+'"')+'><c r="A'+a+'"><v>1</v></c>'+
      '<c r="C'+b+'"><v>47484</v></c></row>'
    const sheet=rows=>archive({
      'xl/workbook.xml':'<workbook><sheets><sheet name="Practice"/></sheets></workbook>',
      'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row><c r="A1"><v>Name</v></c>'+
        '<c r="B1"><v>Notes</v></c><c r="C1"><v>Date</v></c></row>'+rows+'</sheetData></worksheet>'
    })
    assert.deepEqual(await read(sheet('<row r="2"/>'+row(null,7,7)+row(1048576,1048576,1048576))),
      [['Name','Notes','Date'],['1','','47484'],['1','','47484']])
    for(const rows of [row(null,2,3),row(2,3,3),row(null,1,1),row(0,0,0),
      row(3,3,3)+row(null,2,2),row(null,2,2)+row(null,2,2),
      row(null,1048577,1048577),row('x',2,2),'<row r="4"/>'+row(4,4,4)])
      assert.equal(await read(sheet(rows)),'Invalid or unsupported file',rows)
    console.log('Smart Import workbook checks passed')
  }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1})
