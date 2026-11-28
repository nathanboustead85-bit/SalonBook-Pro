# Trusted subscription handler

Internal handler factory only, not a deployed HTTP route. Uses existing verified identity boundary and injected trusted server clock, rejects extra client fields, delegates owner validation and atomic trial creation. Unit tests use verifier and database doubles; prior real emulator tests retained. Production business ownership schema, real token-to-handler integration, HTTP error mapping, rate limiting and status endpoint remain outstanding. No billing or deployment.
