package com.getshitdone.preferences.web;

/** The body of {@code PATCH /preferences}. A field that is null or missing is left alone. */
record PreferencesChangeRequest(String timezone) {}
