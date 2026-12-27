// The stub listens on an IP address while the tests open the web app as
// "localhost". A cookie the browser holds for "localhost" can then only have
// come through the web app's forwarding.
// The test:e2e script builds with API_ORIGIN set to this address.
export const STUB_PORT = 4390;
export const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
