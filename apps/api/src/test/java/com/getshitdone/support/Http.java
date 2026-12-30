package com.getshitdone.support;

import com.jayway.jsonpath.JsonPath;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import tools.jackson.databind.json.JsonMapper;

/**
 * Calls a running API as a browser would. It uses the JDK's client, which logs no request bodies,
 * so that a test can search the logs for a password.
 */
public final class Http {

  private static final HttpClient CLIENT = HttpClient.newHttpClient();
  private static final JsonMapper JSON = JsonMapper.builder().build();

  private final String origin;
  private final String csrfCookieName;

  public Http(int port, String csrfCookieName) {
    this.origin = "http://127.0.0.1:" + port;
    this.csrfCookieName = csrfCookieName;
  }

  public String csrfCookieName() {
    return csrfCookieName;
  }

  public record Reply(HttpResponse<String> response) {

    public int status() {
      return response.statusCode();
    }

    public String body() {
      return response.body();
    }

    public String header(String name) {
      return response.headers().firstValue(name).orElse(null);
    }

    public List<String> cookies() {
      return response.headers().allValues("Set-Cookie");
    }

    public <T> T read(String path) {
      return JsonPath.read(body(), path);
    }

    public String code() {
      return read("$.code");
    }
  }

  public static String json(Object value) {
    return JSON.writeValueAsString(value);
  }

  public Reply send(String method, String path, Map<String, String> headers, String body) {
    try {
      return new Reply(CLIENT.send(request(method, path, headers, body), bodyAsText()));
    } catch (IOException e) {
      throw new IllegalStateException(e);
    } catch (InterruptedException e) {
      throw new IllegalStateException(e);
    }
  }

  public Reply get(String path) {
    return send("GET", path, Map.of(), null);
  }

  /** The headers the web app sends with every change, using a CSRF cookie the API issued. */
  public Map<String, String> csrfHeaders() {
    var prefix = csrfCookieName + "=";
    var token =
        get("/api/v1/me").cookies().stream()
            .filter(cookie -> cookie.startsWith(prefix))
            .map(cookie -> cookie.substring(prefix.length(), cookie.indexOf(';')))
            .findFirst()
            .orElseThrow(() -> new AssertionError("No " + csrfCookieName + " cookie"));
    var headers = new LinkedHashMap<String, String>();
    headers.put("Cookie", prefix + token);
    headers.put("X-XSRF-TOKEN", token);
    headers.put("Content-Type", "application/json");
    return headers;
  }

  public Reply post(String path, String body) {
    return send("POST", path, csrfHeaders(), body);
  }

  public CompletableFuture<Reply> postAsync(String path, Map<String, String> headers, String body) {
    return sendAsync("POST", path, headers, body);
  }

  public CompletableFuture<Reply> sendAsync(
      String method, String path, Map<String, String> headers, String body) {
    return CLIENT
        .sendAsync(request(method, path, headers, body), bodyAsText())
        .thenApply(Reply::new);
  }

  public static String registration(String email, String token, String password, String name) {
    return registration(email, token, password, name, "America/Vancouver");
  }

  /** A null zone is left out of the request. */
  public static String registration(
      String email, String token, String password, String name, String timezone) {
    var body = new LinkedHashMap<String, String>();
    body.put("email", email);
    body.put("invitationToken", token);
    body.put("password", password);
    body.put("displayName", name);
    if (timezone != null) {
      body.put("timezone", timezone);
    }
    return json(body);
  }

  public Reply register(String email, String token, String password, String name) {
    return post("/api/v1/auth/register", registration(email, token, password, name));
  }

  public static String login(String email, String password) {
    var body = new LinkedHashMap<String, String>();
    body.put("email", email);
    body.put("password", password);
    return json(body);
  }

  private HttpRequest request(
      String method, String path, Map<String, String> headers, String body) {
    var request =
        HttpRequest.newBuilder(URI.create(origin + path))
            .method(
                method,
                body == null
                    ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(body));
    headers.forEach(request::header);
    return request.build();
  }

  private static HttpResponse.BodyHandler<String> bodyAsText() {
    return HttpResponse.BodyHandlers.ofString();
  }
}
