package archfixtures.getshitdone.shared;

import java.util.UUID;

/** Allowed: every module may use {@code shared}. */
public record OwnerId(UUID value) {}
