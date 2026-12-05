package uk.co.boustio.staging;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import javax.net.ssl.HttpsURLConnection;
/** Prepared transport; the existing approval boundary prevents all socket access. */
final class StagingHttpsExchange implements CalendarTransport.Exchange {
    @Override public CalendarTransport.Response execute(CalendarTransport.Request request) throws Exception {
        if(!StagingRequestGuard.valid(request)) throw new IllegalArgumentException("Invalid staging request");
        StagingBoundary.approvedEndpoint(StagingBoundary.CANDIDATE_ORIGIN);
        HttpsURLConnection connection=(HttpsURLConnection)request.uri().toURL().openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(request.timeoutMillis());
            connection.setReadTimeout(request.timeoutMillis());
            connection.setUseCaches(false);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Authorization",request.authorization());
            connection.setRequestProperty("Accept","application/json");
            int status=connection.getResponseCode();
            if(status!=200)return new CalendarTransport.Response(status,null,new byte[0]);
            if(connection.getContentLengthLong()>request.maxBytes())throw new java.io.IOException("Response too large");
            try(InputStream in=connection.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){
                    if(n>request.maxBytes()-out.size())throw new java.io.IOException("Response too large");
                    out.write(buffer,0,n);
                }
                return new CalendarTransport.Response(status,connection.getContentType(),out.toByteArray());
            }
        }finally{connection.disconnect();}
    }
}
