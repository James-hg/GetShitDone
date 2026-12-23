package archfixtures.getshitdone.calendar.application;

import archfixtures.getshitdone.calendar.domain.PlainItem;
import archfixtures.getshitdone.shared.OwnerId;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Allowed: a use case with the two Spring annotations section 2 permits. */
@Service
public class ItemService {

  @Transactional
  public List<PlainItem> list(OwnerId owner) {
    return List.of();
  }
}
