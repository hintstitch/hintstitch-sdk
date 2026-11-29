# API compatibility

The self-hosted repository named `hintstitch` owns the SDK contract at `api/openapi.yaml`. For a side-by-side checkout, open `../hintstitch/api/openapi.yaml` from the SDK repository root. The current draft covers email verification and text submission. Capture uploads and agent clarification are still being designed.

Before publishing an SDK release, pin a tagged contract revision and record its supported API major in the release notes. SDK and server package versions advance independently. Within a stable API major, clients tolerate unknown response fields and servers keep existing required inputs and response semantics compatible. Breaking changes require a new API major and an explicit migration path.
