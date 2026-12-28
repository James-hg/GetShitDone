package archfixtures.getshitdone.calendar.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Allowed: saying which transaction is wanted is part of {@code @Transactional}. */
@Service
public class RequiresCallersTransaction {

  @Transactional(propagation = Propagation.MANDATORY)
  public void change() {}
}
