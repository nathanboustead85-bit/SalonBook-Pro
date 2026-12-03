package uk.co.boustio.staging;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.function.Supplier;
import java.util.function.BooleanSupplier;
/** Offline transport contract. No socket or enabled network implementation. */
public final class CalendarTransport {
    private CalendarTransport() {}
    public record Request(URI uri, String authorization, int timeoutMillis, int maxBytes, boolean followRedirects) {}
    public record Response(int status, String contentType, byte[] body) {}
    interface Exchange { Response execute(Request request) throws Exception; }
    interface Renderer { void clear(); void render(String json); }
    static void refresh(Supplier<String> token, BooleanSupplier online, Exchange exchange, Renderer renderer) {
        renderer.clear();
        try {
            String session=token.get();
            if (!online.getAsBoolean() || session==null || session.length()>16384 || !session.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")) return;
            Request request=new Request(URI.create(StagingBoundary.CANDIDATE_ORIGIN+"/api/business-setup?calendar=1"),"Bearer "+session,5000,1048576,false);
            Response response=exchange.execute(request);
            if(response==null || response.status()!=200 || response.contentType()==null || !response.contentType().matches("(?i)application/json(?:;\\s*charset=utf-8)?") || response.body()==null || response.body().length>request.maxBytes()) return;
            String json=StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(response.body())).toString();
            if(CalendarPayload.valid(json) && online.getAsBoolean() && session.equals(token.get())) renderer.render(json);
        } catch(Exception e) { renderer.clear(); }
    }
    public static void connect() { StagingBoundary.approvedEndpoint(StagingBoundary.CANDIDATE_ORIGIN); }
}
