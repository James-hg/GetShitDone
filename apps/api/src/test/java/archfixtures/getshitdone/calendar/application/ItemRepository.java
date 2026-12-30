package archfixtures.getshitdone.calendar.application;

import archfixtures.getshitdone.calendar.domain.PlainItem;
import archfixtures.getshitdone.shared.OwnerId;
import java.util.List;
import java.util.UUID;

/** Allowed: every method starts with the owner. */
public interface ItemRepository {

  List<PlainItem> list(OwnerId owner);

  PlainItem find(OwnerId owner, UUID id);
}
