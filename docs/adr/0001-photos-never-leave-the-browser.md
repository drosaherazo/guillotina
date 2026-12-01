# Photos never leave the browser

Guillotina's core promise is that a user's photos stay on their device, so every step (unzipping, decoding, finding Frames, cropping, zipping the Bundle) runs in the browser, the site is static, and a Content-Security-Policy forbids any connection to another origin, including analytics and hosted fonts. A server would allow heavier processing (machine-learning frame detection, TIFF and HEIC decoding, no dependence on the user's hardware), but it would turn "your photos are never uploaded" from something anyone can verify in this public repository into something users must take on trust.

## Consequences

- Speed and memory depend on the visitor's device; the pipeline handles one Scan at a time so large Batches fit on phones.
- Only formats browsers decode natively are supported (JPEG, PNG, WebP).
- There are no visit statistics. Adding any third-party request means revisiting this decision, not relaxing the CSP quietly.
- An e2e test fails the build if the page requests anything from another origin.
- Because nothing depends on a server, the whole app can be cached by a service worker and work offline; an e2e test cuts a Pair with the network switched off.
