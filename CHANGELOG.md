# Changelog

## [0.6.0](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.5.1...v0.6.0) (2026-12-23)


### Features

* fix sponsor skipping, harden features, optimize connections and refresh UI ([978dcf9](https://github.com/vladanp/vladan-toolkit-extension/commit/978dcf9a0c58e17e2541048424334eb82bff2282))


### Bug Fixes

* **deps:** update @duckduckgo/autoconsent and @biomejs/biome ([a7d23f1](https://github.com/vladanp/vladan-toolkit-extension/commit/a7d23f1e23564ffbfafa37b735e12b0985c6a361))

## [0.5.1](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.5.0...v0.5.1) (2026-12-19)


### Bug Fixes

* **deps:** update dependencies and tooling ([#18](https://github.com/vladanp/vladan-toolkit-extension/issues/18)) ([84249c9](https://github.com/vladanp/vladan-toolkit-extension/commit/84249c9d189b7744a953d0c870585f3891151793))

## [0.5.0](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.4.1...v0.5.0) (2026-12-05)


### Features

* add cookie banner heuristic mode choice and expand tracking, redirect, widget and multilingual rules ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))
* add Copy clean links to strip tracking parameters from Share buttons, Ctrl+C and right-click ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))
* add Copy clean links, update existing features, drop AMP and optimize runtime ([#12](https://github.com/vladanp/vladan-toolkit-extension/issues/12)) ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))
* add SponsorBlock timeline markers, Backspace undo and preview/exclusive categories ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))
* redirect YouTube Shorts to the regular watch player and add 80%+ watched threshold ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))
* remove the "Open normal pages instead of AMP" feature ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))


### Bug Fixes

* **deps:** update dependencies, Node 26.14, pnpm 12.26, tooling and resolve advisories ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))


### Performance

* lazy load autoconsent rules, trim content scripts and optimize DOM and storage hotspots ([5bf0b03](https://github.com/vladanp/vladan-toolkit-extension/commit/5bf0b03990a038809c9bb012603bd8836f71863b))

## [0.4.1](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.4.0...v0.4.1) (2026-11-28)


### Bug Fixes

* **deps:** update dependencies and tooling ([bc9f1d6](https://github.com/vladanp/vladan-toolkit-extension/commit/bc9f1d65f63ac9f11a568f0f54667adba097aabb))

## [0.4.0](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.3.0...v0.4.0) (2026-11-28)


### Features

* improve popup/options UX, consolidate content scripts and fix feature bugs ([d791d71](https://github.com/vladanp/vladan-toolkit-extension/commit/d791d71a048aa9b4c50fe9e0d2d11d30d9c72725))

## [0.3.0](https://github.com/vladanp/vladan-toolkit-extension/compare/v0.2.0...v0.3.0) (2026-11-07)


### Features

* allow copy, paste and right-click on sites that block them ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* block "Leave site?" prompts on pages the user didn't type on ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* default YouTube video quality, picked next to its switch ([b9cb250](https://github.com/vladanp/vladan-toolkit-extension/commit/b9cb2501a4e2458972ebc2be455eb97a07fdcc01))
* hide promoted and suggested posts on LinkedIn ([b9cb250](https://github.com/vladanp/vladan-toolkit-extension/commit/b9cb2501a4e2458972ebc2be455eb97a07fdcc01))
* modern look for the popup and settings page ([370e349](https://github.com/vladanp/vladan-toolkit-extension/commit/370e3492ef4c314c4bb90bfdbfc45e267ff57af2))
* open original pages instead of AMP ([b9cb250](https://github.com/vladanp/vladan-toolkit-extension/commit/b9cb2501a4e2458972ebc2be455eb97a07fdcc01))
* open Reddit posts in their original language instead of a machine translation (?tl=) ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* pause every feature on a site from the popup ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* play YouTube videos with their original audio and title instead of dubs and translations ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* remove the "Always use old Reddit" feature ([d978422](https://github.com/vladanp/vladan-toolkit-extension/commit/d978422d53b4c0e4d13a14d442f4806bbd3af6b5))
* remove the "Hide sticky headers and footers" feature ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* show YouTube dislike counts (Return YouTube Dislike) ([b9cb250](https://github.com/vladanp/vladan-toolkit-extension/commit/b9cb2501a4e2458972ebc2be455eb97a07fdcc01))
* skip link redirect pages (Google, YouTube, Facebook, Instagram, Reddit, LinkedIn and more) ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))


### Bug Fixes

* **deps:** update dependencies ([#4](https://github.com/vladanp/vladan-toolkit-extension/issues/4)) ([7639cd1](https://github.com/vladanp/vladan-toolkit-extension/commit/7639cd1dd86282ad44ebdd5762bbb5217c4eb3ca))
* **deps:** update dependencies, move to Node 26 and pin exact versions ([27d1cfa](https://github.com/vladanp/vladan-toolkit-extension/commit/27d1cfae6e9bb0b325d76bb5e6e949a915c7a6cd))
* no dashes in the UI, comments and docs ([182d87b](https://github.com/vladanp/vladan-toolkit-extension/commit/182d87b3e209b2d59eb1898af227637f8402ed44))
* stop retrying failed YouTube lookups on every page change ([da2ed4a](https://github.com/vladanp/vladan-toolkit-extension/commit/da2ed4ac7359d35404092e53ef163918f325a095))

## [0.2.0](https://github.com/vladanp/vladan-toolkit/compare/v0.1.0...v0.2.0) (2026-10-08)


### Features

* dark pattern detector flags countdown timers and low stock messages ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* decline "Allow notifications?" prompts the page didn't get from a click ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* hide chat widgets ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* hide Google One Tap "Sign in with Google" prompts ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* hide newsletter and signup popups ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* hide watched videos in the YouTube Subscriptions feed ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))
* hide YouTube Shorts, with an on/off switch for every feature ([9d2ee1c](https://github.com/vladanp/vladan-toolkit/commit/9d2ee1c15abe45eb6259b55b4fd0d71148105dff))
* optionally hide sticky headers and footers while scrolled down ([b173223](https://github.com/vladanp/vladan-toolkit/commit/b1732235d50aa34bc0479b51c9784301724f4242))
* optionally open Reddit pages on old Reddit ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))
* Reddit cleaner hides ads, awards and "Trending today" ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))
* reject cookie banners on all websites (DuckDuckGo autoconsent) ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))
* remove tracking parameters such as utm_source and fbclid from links ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))
* skip sponsor segments in YouTube videos (SponsorBlock) ([0d0c283](https://github.com/vladanp/vladan-toolkit/commit/0d0c283c17f439285eaed1071980b85f2d78c564))


### Bug Fixes

* code review findings for the popup and dark pattern features ([8a1edb9](https://github.com/vladanp/vladan-toolkit/commit/8a1edb91935e577b812558efc88f481e4406869d))
