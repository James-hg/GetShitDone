package com.getshitdone.calendar.web;

import com.getshitdone.calendar.application.UndoOffer;
import java.util.UUID;

/** {@code Undo} in the contract. */
record UndoResponse(UUID token, int seconds) {

  static UndoResponse of(UndoOffer offer) {
    return new UndoResponse(offer.token(), offer.seconds());
  }
}
