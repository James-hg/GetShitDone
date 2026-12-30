package com.getshitdone.calendar.web;

/** {@code ItemChanged} in the contract. {@code undo} is null if there is none. */
record ItemChangedResponse(ItemResponse item, UndoResponse undo) {}
