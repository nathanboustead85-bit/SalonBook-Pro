const {test}=require("node:test");
const assert=require("node:assert/strict");
const {projectCalendar}=require("../backend/emulator-calendar-projection.cjs");
const catalogue={services:[{id:"cut",name:"Haircut"}],staff:[{id:"staff",name:"Professional"}]};
const record={id:"booking",businessId:"owner",historical:false,status:"confirmed",revision:1,staffId:"staff",serviceId:"cut",date:"2027-01-05",startMinute:540,endMinute:570,customerUid:"private"};
test("Android payload matches strict contract without exposing customer identity",()=>{
 assert.deepEqual(projectCalendar("owner",[record],catalogue),{synthetic:true,acceptingBookings:false,appointments:[{id:"booking",date:"2027-01-05",start:"09:00",end:"09:30",service:"Haircut",staff:"Professional",status:"confirmed",revision:1}]});
});
test("reject invalid or cross-business records",()=>{
 for(const patch of [{businessId:"other"},{historical:true},{revision:-1},{startMinute:570},{endMinute:1440},{date:"2027-02-30"},{serviceId:"missing"},{status:"pending"}])assert.throws(()=>projectCalendar("owner",[{...record,...patch}],catalogue));
 assert.throws(()=>projectCalendar("owner",[record,record],catalogue));
});
test("sort appointments and retain cancelled status",()=>{
 const result=projectCalendar("owner",[{...record,id:"later",startMinute:600,endMinute:630,status:"cancelled"},record],catalogue);
 assert.deepEqual(result.appointments.map(a=>a.id),["booking","later"]);
 assert.equal(result.appointments[1].status,"cancelled");
});
