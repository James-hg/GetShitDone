package com.getshitdone.identity.application;

import com.getshitdone.identity.domain.Account;
import com.getshitdone.identity.domain.EmailAddress;
import com.getshitdone.identity.domain.NewPassword;
import com.getshitdone.shared.Failure;
import org.springframework.stereotype.Service;

/**
 * Checks who is logging in. It knows nothing about sessions or cookies, and opens no transaction,
 * so that no database connection is held during the slow password check.
 */
@Service
public class SignInService {

  /**
   * Compared against when there is no account, so that an unknown address takes as long as a wrong
   * password. The bcrypt hash, at the same strength as a real one, of a random value that was
   * thrown away.
   */
  private static final String NO_ACCOUNT_HASH =
      "{bcrypt}$2a$10$kwbHHQpxiFZOCAWNxGBLT..jTTUg0tNZIKgLgEaIZ9KE0D17x.NM.";

  private final SignInAttempts attempts;
  private final UserRepository users;
  private final PasswordHasher hasher;

  SignInService(SignInAttempts attempts, UserRepository users, PasswordHasher hasher) {
    this.attempts = attempts;
    this.users = users;
    this.hasher = hasher;
  }

  /**
   * Returns the account that this address and password belong to.
   *
   * @throws Failure {@code BAD_CREDENTIALS}, the same for an unknown address and a wrong password,
   *     or {@code TOO_MANY_ATTEMPTS}
   */
  public Account signIn(EmailAddress email, String password) {
    var wait = attempts.tryAttempt(email);
    if (wait.isPresent()) {
      throw Failure.tooMany("TOO_MANY_ATTEMPTS", wait.get());
    }
    var account = users.findByEmail(email);
    var matches =
        hasher.matches(
            password == null ? "" : NewPassword.standardForm(password),
            account.map(Account::passwordHash).orElse(NO_ACCOUNT_HASH));
    if (account.isEmpty() || !matches) {
      throw badCredentials();
    }
    attempts.succeeded(email);
    return account.get();
  }

  /** The one answer to a login that does not work, whatever the reason. */
  public static Failure badCredentials() {
    return new Failure(Failure.Kind.UNAUTHENTICATED, "BAD_CREDENTIALS");
  }
}
