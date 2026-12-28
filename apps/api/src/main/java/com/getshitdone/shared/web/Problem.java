package com.getshitdone.shared.web;

import com.getshitdone.shared.FieldError;
import java.util.List;

/** The body of every failure, as the contract defines it. */
record Problem(
    int status, String code, String title, List<FieldError> fieldErrors, String requestId) {}
