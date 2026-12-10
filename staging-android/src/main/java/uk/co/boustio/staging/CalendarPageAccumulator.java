package uk.co.boustio.staging;
import org.json.*;
import java.time.LocalDate;
import java.util.*;
/** Offline page assembly; publish only after the terminal page validates. */
final class CalendarPageAccumulator {
 private final String from,to;
 private final int pageSize;
 private final Set<String> ids=new HashSet<>(),cursors=new HashSet<>();
 private final List<JSONObject> rows=new ArrayList<>();
 private boolean complete,failed;
 CalendarPageAccumulator(String from,String to,int pageSize){
  if(pageSize<1||pageSize>200||LocalDate.parse(from).isAfter(LocalDate.parse(to))||LocalDate.parse(from).plusDays(31).isBefore(LocalDate.parse(to)))throw new IllegalArgumentException("Invalid range");
  this.from=from;this.to=to;this.pageSize=pageSize;
 }
 JSONObject append(String json)throws JSONException{
  if(complete||failed)throw new IllegalStateException("Closed");
  try{
   JSONTokener parser=new JSONTokener(json);
   JSONObject page=(JSONObject)parser.nextValue();
   if(parser.nextClean()!=0||page.length()!=4||!page.has("nextCursor"))throw new JSONException("Invalid page");
   Object cursor=page.remove("nextCursor");
   if(!CalendarPayload.valid(page.toString()))throw new JSONException("Invalid payload");
   JSONArray a=page.getJSONArray("appointments");
   if(a.length()>pageSize||rows.size()+a.length()>5000)throw new JSONException("Page limit");
   for(int i=0;i<a.length();i++){
    JSONObject row=a.getJSONObject(i);String date=row.getString("date");
    if(date.compareTo(from)<0||date.compareTo(to)>0||!ids.add(row.getString("id")))throw new JSONException("Invalid row");
    rows.add(row);
   }
   if(cursor==JSONObject.NULL){complete=true;return null;}
   if(!(cursor instanceof JSONObject c)||c.length()!=2||a.length()!=pageSize)throw new JSONException("Invalid cursor");
   String date=c.getString("date"),id=c.getString("id");
   if(!id.matches("[A-Za-z0-9_-]{1,128}")||!cursors.add(date+"/"+id))throw new JSONException("Repeated cursor");
   boolean found=false;
   for(int i=0;i<a.length();i++){JSONObject row=a.getJSONObject(i);if(id.equals(row.getString("id"))&&date.equals(row.getString("date")))found=true;}
   if(!found)throw new JSONException("Invalid cursor");
   return c;
  }catch(Exception e){failed=true;rows.clear();throw new JSONException("Invalid calendar sequence");}
 }
 String finish()throws JSONException{
  if(!complete||failed)throw new IllegalStateException("Incomplete");
  rows.sort(Comparator.comparing((JSONObject r)->r.optString("date")).thenComparing(r->r.optString("start")).thenComparing(r->r.optString("id")));
  return new JSONObject().put("synthetic",true).put("acceptingBookings",false).put("appointments",new JSONArray(rows)).toString();
 }
}
