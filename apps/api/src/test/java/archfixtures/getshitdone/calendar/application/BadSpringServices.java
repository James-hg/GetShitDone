package archfixtures.getshitdone.calendar.application;

import jakarta.servlet.http.HttpServletRequest;
import java.net.http.HttpRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Bad use cases for rule 8, one mistake each. */
public final class BadSpringServices {

  @Component
  public static class UsesAnotherSpringAnnotation {}

  public static class UsesAnotherSpringClass {
    TransactionTemplate transactions;
  }

  public static class UsesAnHttpStatus {
    HttpStatus status;
  }

  public static class UsesTheServletRequest {
    HttpServletRequest request;
  }

  public static class MakesHttpCalls {
    HttpRequest request;
  }
}
