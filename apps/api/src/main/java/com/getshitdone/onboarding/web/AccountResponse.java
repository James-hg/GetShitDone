package com.getshitdone.onboarding.web;

import java.util.UUID;

/** {@code AccountSummary} in the contract. */
record AccountResponse(UUID id, String email, String displayName) {}
