package archfixtures.getshitdone.calendar.web;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.web.bind.annotation.RestController;

/** Bad (rule 2): a controller that skips the use case and holds a repository. */
@RestController
public class ShortcutController {
  JpaRepository<Object, UUID> items;
}
