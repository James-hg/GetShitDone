package com.getshitdone.shared;

import java.util.Objects;
import java.util.UUID;

/** The account that owns a piece of data. A type of its own, so it cannot be swapped with an id. */
public record OwnerId(UUID value) {

  public OwnerId {
    Objects.requireNonNull(value);
  }
}
