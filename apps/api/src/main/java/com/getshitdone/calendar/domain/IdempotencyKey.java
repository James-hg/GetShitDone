package com.getshitdone.calendar.domain;

import java.util.Objects;
import java.util.UUID;

/** Chosen by the client, one for each form, so that sending it again saves nothing new. */
public record IdempotencyKey(UUID value) {

  public IdempotencyKey {
    Objects.requireNonNull(value);
  }
}
