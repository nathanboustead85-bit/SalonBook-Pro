package uk.co.boustio.staging;
final class CalendarRetryPolicy {
 static boolean retryableStatus(int status){return status==409||status==429||(status>=500&&status<=599);}
 static long delay(int completedRetries){return completedRetries>=0&&completedRetries<3?1000L<<completedRetries:-1;}
}
