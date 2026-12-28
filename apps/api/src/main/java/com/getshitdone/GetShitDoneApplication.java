package com.getshitdone;

import com.getshitdone.identity.infrastructure.InviteCommand;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Without the exclusion, Spring makes up a user and prints its password at startup.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class GetShitDoneApplication {

  public static void main(String[] args) {
    if (InviteCommand.isRequested(args)) {
      System.exit(InviteCommand.launch(GetShitDoneApplication.class, args));
    }
    SpringApplication.run(GetShitDoneApplication.class, args);
  }
}
