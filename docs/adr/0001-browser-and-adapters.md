# 0001 — Share one browser implementation

**Status:** Accepted

Keep the browser widget and framework adapters together in the Hintstitch SDK repository. Browser owns the UI, networking and capture behavior. React is the first adapter. Vue and Angular adapters can join when there is an integration to support.

An adapter depends on the browser package. Browser has no dependency on an adapter. This lets a single capture fix reach every integration while keeping framework-specific lifecycles local.
