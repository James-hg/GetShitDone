package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.application.InvitationService;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.shared.Failure;
import java.io.PrintStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.Banner;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.stereotype.Component;

/**
 * {@code invite <email>}: prints a one-time registration link. It runs on the operator's computer,
 * so no public page can create invitations.
 */
@Component
public class InviteCommand {

  private static final String NAME = "invite";

  private final InvitationService invitations;
  private final String webOrigin;

  InviteCommand(InvitationService invitations, @Value("${app.web-origin:}") String webOrigin) {
    this.invitations = invitations;
    this.webOrigin = webOrigin;
  }

  public static boolean isRequested(String[] args) {
    var words = words(args);
    return !words.isEmpty() && words.getFirst().equals(NAME);
  }

  /** Starts the application without a web server, runs the command and returns the exit code. */
  public static int launch(Class<?> application, String[] args) {
    var words = words(args);
    if (words.size() != 2) {
      System.err.println("Usage: invite <email>");
      return 2;
    }
    var spring = new SpringApplication(application);
    spring.setWebApplicationType(WebApplicationType.NONE);
    spring.setBannerMode(Banner.Mode.OFF);
    // Keeps startup messages out of the way of the link.
    spring.setDefaultProperties(Map.of("logging.level.root", "warn"));

    var arguments = new ArrayList<>(List.of(args));
    // Flyway off: running this from a newer checkout must not change the production database.
    arguments.add("--spring.flyway.enabled=false");
    try (var context = spring.run(arguments.toArray(String[]::new))) {
      return context.getBean(InviteCommand.class).run(words.get(1), System.out, System.err);
    } catch (RuntimeException e) {
      // Spring has already logged why it could not start.
      System.err.println("No invitation was created: " + e.getClass().getSimpleName());
      return 1;
    }
  }

  /** The link goes to {@code out} and nowhere else. It never goes through a logger. */
  public int run(String email, PrintStream out, PrintStream err) {
    if (webOrigin.isBlank()) {
      err.println("Set app.web-origin to the address of the web app.");
      return 1;
    }
    try {
      var token = invitations.invite(EmailAddress.of(email));
      var origin = webOrigin.replaceAll("/+$", "");
      out.println(origin + "/register#invite=" + token.value());
      return 0;
    } catch (Failure failure) {
      if (failure.fieldErrors().isEmpty()) {
        // The only other refusal the service makes.
        err.println("That address already has an account.");
      } else {
        failure.fieldErrors().forEach(error -> err.println(error.message()));
      }
      return 1;
    }
  }

  private static List<String> words(String[] args) {
    return new DefaultApplicationArguments(args).getNonOptionArgs();
  }
}
