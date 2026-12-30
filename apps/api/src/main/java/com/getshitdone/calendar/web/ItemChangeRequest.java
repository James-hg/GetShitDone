package com.getshitdone.calendar.web;

import com.getshitdone.calendar.domain.ItemChange.Given;

/**
 * {@code ItemChange} in the contract. A class with setters and not a record, because a setter runs
 * only for a field that was sent. That is how an omitted field is told from a null one.
 */
class ItemChangeRequest {

  Given<String> title;
  Given<String> type;
  Given<Boolean> allDay;
  Given<String> startDate;
  Given<String> endDate;
  Given<String> timezone;
  Given<String> startLocal;
  Given<String> endLocal;
  Given<String> categoryId;
  Given<Boolean> countsTowardWorkload;
  Given<Boolean> blocksAvailability;
  Given<String> description;
  Given<String> location;

  public void setTitle(String value) {
    title = new Given<>(value);
  }

  public void setType(String value) {
    type = new Given<>(value);
  }

  public void setAllDay(Boolean value) {
    allDay = new Given<>(value);
  }

  public void setStartDate(String value) {
    startDate = new Given<>(value);
  }

  public void setEndDate(String value) {
    endDate = new Given<>(value);
  }

  public void setTimezone(String value) {
    timezone = new Given<>(value);
  }

  public void setStartLocal(String value) {
    startLocal = new Given<>(value);
  }

  public void setEndLocal(String value) {
    endLocal = new Given<>(value);
  }

  public void setCategoryId(String value) {
    categoryId = new Given<>(value);
  }

  public void setCountsTowardWorkload(Boolean value) {
    countsTowardWorkload = new Given<>(value);
  }

  public void setBlocksAvailability(Boolean value) {
    blocksAvailability = new Given<>(value);
  }

  public void setDescription(String value) {
    description = new Given<>(value);
  }

  public void setLocation(String value) {
    location = new Given<>(value);
  }

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "ItemChangeRequest[redacted]";
  }
}
