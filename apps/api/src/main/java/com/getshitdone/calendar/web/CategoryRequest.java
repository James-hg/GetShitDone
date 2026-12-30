package com.getshitdone.calendar.web;

/**
 * The body of {@code POST} and {@code PATCH}: {@code NewCategory} and {@code CategoryChange} in the
 * contract. Every field is an object, so that a missing one stays null and never becomes false.
 */
record CategoryRequest(String name, String color, Boolean countsTowardWorkload) {}
