const penny = visit => Math.round(visit.service.price*100)
export const revenue = rows => rows.reduce((n,v)=>n+(v.done?penny(v):0),0)/100

function totals(rows){
  let earned=0, booked=0, served=0
  for(const visit of rows){
    if(visit.done){earned+=penny(visit);served++}
    else booked+=penny(visit)
  }
  return {earned,booked,served,count:rows.length}
}

export function financialPanel({studio,offset,dayAt,format,pounds,row,period,analytics}){
  const root=document.querySelector('#details')
  const money=pence=>pounds(pence/100)
  const options=list=>list.map((item,id)=>`<option value="${id}">${studio.text(item.name)}</option>`).join('')
  root.innerHTML=`<p class="practice">Practice estimates · Served visits count as sales. No payments are processed.</p>
    <div class="filters">
      <label>Period<select id="range">${[1,7,14,30].map(n=>`<option value="${n}">${n===1?'Selected day':n+' days'}</option>`).join('')}</select></label>
      <label>Employee<select id="employee"><option value="">All employees</option>${options(studio.records.Employees)}</select></label>
      <label>Service<select id="treatment"><option value="">All services</option>${options(studio.records.Services)}</select></label>
    </div>
    <button id="download" class="primary">Download daily totals CSV</button>
    <small>Local file · Excludes names and contact details</small>
    <div id="statement" aria-live="polite"></div>`
  const range=root.querySelector('#range')
  range.value=analytics?period:1
  function update(){
    const length=Number(range.value)
    const employee=root.querySelector('#employee').value
    const treatment=root.querySelector('#treatment').value
    function series(end){
      return Array.from({length},(_,i)=>{
        const day=end-length+i+1
        const entries=studio.visits(day).filter(v=>
          (!employee||v.employee===Number(employee)) && (!treatment||v.serviceId===Number(treatment)))
        return {day,entries,...totals(entries)}
      })
    }
    const days=series(offset)
    const entries=days.flatMap(d=>d.entries)
    const current=totals(entries)
    const prior=totals(series(offset-length).flatMap(d=>d.entries))
    const delta=current.earned-prior.earned
    const peak=Math.max(...days.map(d=>d.earned),1)
    const start=format(dayAt(days[0].day))
    const end=format(dayAt(offset))
    const comparison=prior.earned ? ' ('+(100*delta/prior.earned).toFixed(1)+'%)':''
    const average=current.served?money(Math.round(current.earned/current.served)):'—'
    const groups=new Map()
    for(const v of entries){
      const group=analytics?v.staff:v.service.name
      groups.set(group,(groups.get(group)??0)+(v.done?penny(v):0))
    }
    const rows=Array.from(groups).sort((a,b)=>b[1]-a[1]).map(([label,sum])=>row(label,money(sum))).join('')
    root.querySelector('#statement').innerHTML=`
      <div class="balance"><small>${length===1?start:start+' – '+end}</small>
        <strong id="earned">${money(current.earned)}</strong>
        <span>Sales · ${current.served} served of ${current.count} visits</span></div>
      ${row('Upcoming value',money(current.booked))}
      ${row('Average per served visit',average)}
      ${row('Change vs previous '+(length===1?'day':length+' days'),(delta>0?'+':'')+money(delta)+comparison)}
      <h3>Sales by ${analytics?'employee':'service'}</h3>
      ${rows||'<p>No visits match these filters.</p>'}
      ${!analytics && length===1?'<details><summary>Served visits</summary>'+entries.filter(v=>v.done).map(v=>row(v.name,money(penny(v)))).join('')+'</details>':''}
      <details open><summary>Daily breakdown</summary>
        ${days.slice().reverse().map(d=>`<div class="daily"><span>${format(dayAt(d.day),{day:'numeric',month:'short'})}</span>
          <progress aria-label="Sales on ${format(dayAt(d.day))}" max="${peak}" value="${d.earned}"></progress>
          <strong>${money(d.earned)}</strong></div>`).join('')}
      </details>`
    root.querySelector('#download').onclick=()=>{
      const csv=['Mode,Day,Visits,Served,Sales GBP,Upcoming GBP']
      for(const d of days)csv.push(['Practice',format(dayAt(d.day),{day:'2-digit',month:'2-digit',year:'numeric'}),
        d.count,d.served,(d.earned/100).toFixed(2),(d.booked/100).toFixed(2)].join(','))
      const url=URL.createObjectURL(new Blob([csv.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
      const link=document.createElement('a')
      link.href=url
      link.download='Boustio-practice-'+length+'-day.csv'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),10000)
    }
  }
  root.querySelectorAll('select').forEach(control=>control.onchange=update)
  update()
}

