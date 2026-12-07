# Releasing PlayGuard

Every PR and push to main runs type checking (including Electron), unit tests,
browser regression tests, UI end-to-end tests, and release-manifest tests on
Linux, macOS and Windows. After those pass, all three desktop installers are
built and smoke-tested, including launching the bundled Chromium and WebKit.
Download trial installers from the Check run's `playguard-*` artifacts.

## Release

1. Update `apps/desktop/package.json` and its lock with
   `npm version <version> --no-git-tag-version --prefix apps/desktop`.
2. Move the relevant `## Unreleased` changes to a matching `## <version>` heading
   in CHANGELOG.md. Commit and merge the change.
3. Push `v<version>` pointing to that commit. The tag and changelog are validated
   before any builds start. Do not reuse a published version.
4. Release runs the checks, builds every platform, starts the packaged app and
   both browsers, and verifies the Mac signature. Only after every job succeeds
   does one publisher create a draft, upload the complete set and publish it.
   No release is published by a matrix job. A failed upload leaves a draft,
   which is safe to retry; an already published version is never overwritten.

The publisher checks every update file's SHA-512 and size, merges both Mac
architectures into `latest-mac.yml`, and publishes SHA256SUMS.txt. ZIPs,
blockmaps and latest*.yml must stay in the release: installed apps need them.
Windows and signed Mac copies update on quit; unsigned Mac copies link to the
download page. Updates keep reports and settings.

Actions → Release → Run workflow builds a branch without publishing it. Use
this to test signing before tagging. These workflows require Actions to be
enabled and the publishing job's built-in GITHUB_TOKEN to have contents:write.
No personal access token is required. Forks can run unsigned builds; they do
not inherit the upstream repository's secrets. After merging, select the Check
workflow as a required PR check in repository settings if your policy requires it.

## Signing and first-run simplicity

Unsigned trial builds work without credentials. Windows installs for the
current user in one click and launches the app; no administrator access is
requested. The Mac DMG has an Applications shortcut, and opening the app from
outside Applications offers to move it there.

To distribute signed production installers, add repository Actions secrets:

| Secret | Purpose |
| --- | --- |
| CSC_LINK | Base64 Developer ID Application .p12 certificate for macOS |
| CSC_KEY_PASSWORD | Certificate password |
| APPLE_ID | Apple account used for notarization |
| APPLE_APP_SPECIFIC_PASSWORD | Its app-specific notarization password |
| APPLE_TEAM_ID | Apple Developer team |
| WIN_CSC_LINK | Base64 Windows code-signing .pfx certificate |
| WIN_CSC_KEY_PASSWORD | Its password |

For Mac only, set `PLAYGUARD_SIGNED_MAC=true` and leave
`PLAYGUARD_SIGNED_WINDOWS` and `PLAYGUARD_SIGNED_RELEASES` unset. Windows
remains unsigned and does not require credentials. Later enable
`PLAYGUARD_SIGNED_WINDOWS=true` when its signing credentials are ready.
`PLAYGUARD_SIGNED_RELEASES=true` still requires signing on both platforms.
The build fails if required credentials are missing: it never silently publishes
an unsigned installer as signed. macOS enables hardened runtime and notarization;
the signed app also enables automatic Mac updates. No code change is needed.
For a manual Mac trial, choose only `signed_mac` in Run workflow.
`signed_windows` enables Windows signing; `signed` requires both.
The release page describes the signing status of each platform separately.

### Connect an existing Apple Developer membership

1. In [Apple Developer Certificates](https://developer.apple.com/account/resources/certificates/list),
   create a **Developer ID Application** certificate using a certificate signing
   request from Keychain Access. For these DMG/ZIP builds, use Application,
   not Developer ID Installer or Apple Development. See
   [Apple's instructions](https://developer.apple.com/help/account/certificates/create-developer-id-certificates).
2. Install the downloaded certificate on the Mac that generated the request.
   In Keychain Access → My Certificates, export the certificate **with its private
   key** as a password-protected `.p12`. Keep the original in secure storage.
3. Add its base64 contents as `CSC_LINK` and its export password as
   `CSC_KEY_PASSWORD` in the **original repository's** Settings → Secrets and
   variables → Actions. Do not commit the file or send it in chat.
4. Add `APPLE_ID`, `APPLE_TEAM_ID` (membership details), and an
   [app-specific password](https://support.apple.com/en-us/102654) as
   `APPLE_APP_SPECIFIC_PASSWORD`. Do not use the main Apple account password.
5. After merging this workflow, run Release on main with only `signed_mac`
   checked. This builds artifacts without publishing. CI checks the signature,
   stapled notarization ticket, Gatekeeper assessment and packaged app startup.
6. After a successful trial, set `PLAYGUARD_SIGNED_MAC=true` for tagged releases.

Windows signing can be added independently. The current integration accepts a
PFX supplied by a compatible signing provider. New public code-signing keys
usually require hardware or cloud storage; do not buy a certificate assuming
it can be exported to PFX. Cloud signing needs its own integration before
`PLAYGUARD_SIGNED_WINDOWS` is enabled.

Certificates must be supplied by the owner; they are not generated by CI.
Unsigned Mac downloads still require Open Anyway, and unsigned Windows builds
may show SmartScreen. Even signed Windows downloads can initially show a
reputation warning. Do not disable Gatekeeper or SmartScreen to install PlayGuard.

## Local verification

```sh
npm ci
npm ci --prefix apps/desktop
npx playwright install chromium
npm run verify
npm run typecheck --prefix apps/desktop
npm run dist --prefix apps/desktop
node apps/desktop/scripts/smoke.mjs
```

The smoke test uses a temporary data directory and a separate port. Signing
uses graceful-fs before loading electron-builder, so its parallel binary scan
queues file opens instead of failing with EMFILE on the bundled WebKit.
Always build through `npm run package` / `npm run dist`, not the bare builder CLI.
The wrapper is validated against the pinned electron-builder 26.x dependency;
review its signing configuration before upgrading to 27.x.
