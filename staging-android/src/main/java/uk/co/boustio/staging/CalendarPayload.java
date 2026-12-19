package uk.co.boustio.staging;
import org.json.*;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.Set;
/** Strict synthetic calendar response validation, before any rendering. */
final class CalendarPayload {
    private static Set<String> keys(JSONObject object) {
        Set<String> result=new HashSet<>();
        java.util.Iterator<String> iterator=object.keys();
        while(iterator.hasNext())result.add(iterator.next());
        return result;
    }
    static JSONObject parseResponse(String json) throws JSONException {
        // JSONTokener can treat a literal NUL as end of input. Check the full
        // response before parsing so a valid prefix cannot hide another calendar.
        for(int i=0;i<json.length();i++){
            char c=json.charAt(i);
            if(c<0x20 && c!='\t' && c!='\n' && c!='\r')throw new JSONException("Invalid calendar character");
        }
        JSONTokener tokener=new JSONTokener(json);
        Object value=tokener.nextValue();
        if(!(value instanceof JSONObject root)||tokener.nextClean()!=0)
            throw new JSONException("Expected one calendar object");
        return root;
    }
    static boolean valid(String json) {
        try {
            JSONObject root=parseResponse(json);
            if(!keys(root).equals(Set.of("synthetic","acceptingBookings","appointments"))||!Boolean.TRUE.equals(root.get("synthetic"))||!Boolean.FALSE.equals(root.get("acceptingBookings")))return false;
            JSONArray rows=root.getJSONArray("appointments");
            if(rows.length()>500)return false;
            Set<String> ids=new HashSet<>();
            for(int i=0;i<rows.length();i++){
                JSONObject row=rows.getJSONObject(i);
                if(!keys(row).equals(Set.of("id","date","start","end","service","staff","status","revision")))return false;
                for(String key:Set.of("id","date","start","end","service","staff","status")){
                    Object v=row.get(key);
                    if(!(v instanceof String s)||s.isBlank()||s.length()>160||s.chars().anyMatch(Character::isISOControl))return false;
                }
                if(!ids.add(row.getString("id"))||!Set.of("confirmed","cancelled").contains(row.getString("status")))return false;
                Object revision=row.get("revision");
                if(!(revision instanceof Integer||revision instanceof Long)||((Number)revision).longValue()<0||((Number)revision).longValue()>9007199254740991L)return false;
                String date=row.getString("date"),start=row.getString("start"),end=row.getString("end");
                if(!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!start.matches("[0-9]{2}:[0-9]{2}")||!end.matches("[0-9]{2}:[0-9]{2}"))return false;
                LocalDate.parse(date);
                if(!LocalTime.parse(start).isBefore(LocalTime.parse(end)))return false;
            }
            return true;
        }catch(Exception e){return false;}
    }
}
