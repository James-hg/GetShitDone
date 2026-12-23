package archfixtures.getshitdone.calendar.infrastructure;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.util.UUID;

/** Allowed here. The bad examples reach for it from other layers and modules. */
@Entity
public class ItemEntity {
  @Id UUID id;
}
