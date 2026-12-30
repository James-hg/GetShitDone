package com.getshitdone.calendar.web;

/**
 * {@code NewItem} in the contract. Dates, times and the category id arrive as text, because saving
 * once compares them exactly as they were sent.
 */
record CreateItemRequest(
    String type,
    String title,
    Boolean allDay,
    String startDate,
    String endDate,
    String timezone,
    String startLocal,
    String endLocal,
    String categoryId,
    Boolean countsTowardWorkload,
    Boolean blocksAvailability,
    String description,
    String location) {

  /** Titles are private, so they stay out of logs. */
  @Override
  public String toString() {
    return "CreateItemRequest[redacted]";
  }
}
