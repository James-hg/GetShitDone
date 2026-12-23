package archfixtures.getshitdone.calendar.domain;

import org.springframework.stereotype.Component;

/** Bad (rule 1): a domain class that knows about Spring. */
@Component
public class SpringAwareItem {}
