package com.getshitdone.support;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Keeps cookies between requests as a browser does, and sends the CSRF cookie's value back in the
 * header as the web app does.
 */
public final class Browser {

  private final Http http;
  private final Map<String, String> cookies = new LinkedHashMap<>();

  public Browser(Http http) {
    this.http = http;
  }

  public Http.Reply get(String path) {
    return send("GET", path, headers(), null);
  }

  /** Fetches a CSRF cookie first if there is none, as any first page load does. */
  public Http.Reply post(String path, String body) {
    if (csrfToken() == null) {
      get("/api/v1/me");
    }
    return send("POST", path, headers(), body);
  }

  /** A change with headers of its own, such as a key. */
  public Http.Reply post(String path, String body, Map<String, String> extra) {
    if (csrfToken() == null) {
      get("/api/v1/me");
    }
    var headers = headers();
    headers.putAll(extra);
    return send("POST", path, headers, body);
  }

  public Http.Reply patch(String path, String body) {
    if (csrfToken() == null) {
      get("/api/v1/me");
    }
    return send("PATCH", path, headers(), body);
  }

  public Http.Reply delete(String path) {
    return delete(path, Map.of());
  }

  public Http.Reply delete(String path, Map<String, String> extra) {
    if (csrfToken() == null) {
      get("/api/v1/me");
    }
    var headers = headers();
    headers.putAll(extra);
    return send("DELETE", path, headers, null);
  }

  public Http.Reply patch(String path, String body, Map<String, String> extra) {
    if (csrfToken() == null) {
      get("/api/v1/me");
    }
    var headers = headers();
    headers.putAll(extra);
    return send("PATCH", path, headers, body);
  }

  public Http.Reply logIn(String email, String password) {
    return post("/api/v1/auth/login", Http.login(email, password));
  }

  public Http.Reply logOut() {
    return post("/api/v1/auth/logout", null);
  }

  public String cookie(String name) {
    return cookies.get(name);
  }

  public void setCookie(String name, String value) {
    cookies.put(name, value);
  }

  public String csrfToken() {
    return cookies.get(http.csrfCookieName());
  }

  /** The headers of a change made with the cookies held now. */
  public Map<String, String> headers() {
    var headers = new LinkedHashMap<String, String>();
    if (!cookies.isEmpty()) {
      headers.put(
          "Cookie",
          cookies.entrySet().stream()
              .map(cookie -> cookie.getKey() + "=" + cookie.getValue())
              .collect(Collectors.joining("; ")));
    }
    if (csrfToken() != null) {
      headers.put("X-XSRF-TOKEN", csrfToken());
    }
    headers.put("Content-Type", "application/json");
    return headers;
  }

  private Http.Reply send(String method, String path, Map<String, String> headers, String body) {
    var reply = http.send(method, path, headers, body);
    for (var header : reply.cookies()) {
      var pair = header.split(";", 2)[0];
      var name = pair.substring(0, pair.indexOf('='));
      var value = pair.substring(pair.indexOf('=') + 1);
      if (value.isEmpty() || header.contains("Max-Age=0")) {
        cookies.remove(name);
      } else {
        cookies.put(name, value);
      }
    }
    return reply;
  }
}
