package archfixtures.getshitdone.calendar.domain;

import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Date;

/**
 * Allowed in domain: each JDK class that rule 1 names, a random source it is given, and a date of a
 * given moment.
 */
public final class NamedJdkItem {

  public byte[] digest(String text, SecureRandom random) throws NoSuchAlgorithmException {
    var salt = new byte[16];
    random.nextBytes(salt);
    Charset charset = StandardCharsets.UTF_8;
    var digest = MessageDigest.getInstance("SHA-256");
    digest.update(salt);
    return digest.digest(Normalizer.normalize(text, Normalizer.Form.NFC).getBytes(charset));
  }

  public Date dateOf(long millis) {
    return new Date(millis);
  }
}
