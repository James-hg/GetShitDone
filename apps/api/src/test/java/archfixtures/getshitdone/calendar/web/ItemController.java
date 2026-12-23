package archfixtures.getshitdone.calendar.web;

import archfixtures.getshitdone.calendar.application.ItemService;
import archfixtures.getshitdone.calendar.domain.PlainItem;
import archfixtures.getshitdone.shared.OwnerId;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Allowed: calls its own application layer and reads domain objects. */
@RestController
public class ItemController {

  private final ItemService service;

  ItemController(ItemService service) {
    this.service = service;
  }

  @GetMapping("/fixture-items")
  List<PlainItem> list(OwnerId owner) {
    return service.list(owner);
  }
}
