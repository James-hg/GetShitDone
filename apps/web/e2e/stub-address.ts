// The stub listens on an IP address while the tests open the web app as
// "localhost". A cookie the browser holds for "localhost" can then only have
// come through the web app's forwarding.
// STUB_PORT changes the port, for when another run is using it. The test:e2e
// script reads it too, and builds with API_ORIGIN set to this address.
export const STUB_PORT = Number(process.env.STUB_PORT || 4390);
export const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
