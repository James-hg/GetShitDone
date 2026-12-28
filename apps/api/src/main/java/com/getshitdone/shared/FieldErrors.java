package com.getshitdone.shared;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

/**
 * Runs several field checks and reports all of their errors at once. Each rule stays in its value
 * type, and the person sees every problem together.
 */
public final class FieldErrors {

  private final List<FieldError> errors = new ArrayList<>();

  /**
   * Returns what {@code check} returns. If it refuses a field, remembers why and returns null, so
   * call {@link #throwIfAny} before using any result.
   */
  public <T> T check(Supplier<T> check) {
    try {
      return check.get();
    } catch (Failure failure) {
      if (failure.fieldErrors().isEmpty()) {
        throw failure;
      }
      errors.addAll(failure.fieldErrors());
      return null;
    }
  }

  public void throwIfAny() {
    if (!errors.isEmpty()) {
      throw Failure.invalidFields(errors);
    }
  }
}
