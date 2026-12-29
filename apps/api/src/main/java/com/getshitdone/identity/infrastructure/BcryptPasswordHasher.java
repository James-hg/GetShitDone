package com.getshitdone.identity.infrastructure;

import com.getshitdone.identity.application.PasswordHasher;
import com.getshitdone.identity.domain.NewPassword;
import java.util.Map;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
class BcryptPasswordHasher implements PasswordHasher {

  /** Writes {@code {bcrypt}} before each hash, so the algorithm can be changed later. */
  private final PasswordEncoder encoder =
      new DelegatingPasswordEncoder("bcrypt", Map.of("bcrypt", new BCryptPasswordEncoder(10)));

  @Override
  public String hash(NewPassword password) {
    return encoder.encode(password.value());
  }

  @Override
  public boolean matches(String password, String hash) {
    return encoder.matches(password, hash);
  }
}
