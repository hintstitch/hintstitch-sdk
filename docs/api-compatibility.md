# API compatibility

The self-hosted repository named `hintstitch` owns the SDK contract at `api/openapi.yaml`. For a side-by-side checkout, open `../hintstitch/api/openapi.yaml` from the SDK repository root. The widget targets contract 0.2 on the v1 route. Screenshot and pathname submissions require its multipart support. Older text-only clients continue to work against the updated server.

Before publishing an SDK release, pin a tagged contract revision and record its supported API major in the release notes. SDK and server package versions advance independently. Within a stable API major, clients tolerate unknown response fields and servers keep existing required inputs and response semantics compatible. Breaking changes require a new API major and an explicit migration path.
