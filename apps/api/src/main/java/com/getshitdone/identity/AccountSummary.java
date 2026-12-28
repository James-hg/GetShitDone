package com.getshitdone.identity;

import com.getshitdone.shared.OwnerId;

/** The parts of an account that are safe to show. */
public record AccountSummary(OwnerId id, String email, String displayName) {}
