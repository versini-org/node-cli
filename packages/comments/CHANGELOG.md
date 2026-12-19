# Changelog

## [1.1.12](https://github.com/versini-org/node-cli/compare/comments-v1.1.11...comments-v1.1.12) (2026-12-19)


### Bug Fixes

* **comments:** keep a new statement on its own line and add no blank line before */ ([#795](https://github.com/versini-org/node-cli/issues/795)) ([ae062ff](https://github.com/versini-org/node-cli/commit/ae062ff80b0bec1d0cd8b42e5727babe2b399d30))

## [1.1.11](https://github.com/versini-org/node-cli/compare/comments-v1.1.10...comments-v1.1.11) (2026-12-18)


### Bug Fixes

* bump non-breaking dependencies to latest ([#790](https://github.com/versini-org/node-cli/issues/790)) ([f2ff0ec](https://github.com/versini-org/node-cli/commit/f2ff0eccdba4ffb3c930132024915edfa9871a7d))

## [1.1.10](https://github.com/versini-org/node-cli/compare/comments-v1.1.9...comments-v1.1.10) (2026-11-23)


### Bug Fixes

* bump non-breaking dependencies to latest ([#759](https://github.com/versini-org/node-cli/issues/759)) ([275852d](https://github.com/versini-org/node-cli/commit/275852d71e1ab9427232efac479c93033b4639a2))

## [1.1.9](https://github.com/versini-org/node-cli/compare/comments-v1.1.8...comments-v1.1.9) (2026-11-06)


### Bug Fixes

* **comments:** keep the code lines of an unfenced [@example](https://github.com/example) block as they are ([#744](https://github.com/versini-org/node-cli/issues/744)) ([908f20c](https://github.com/versini-org/node-cli/commit/908f20c7c0229ad43e8be7cffbbacb6eac5f5e69))

## [1.1.8](https://github.com/versini-org/node-cli/compare/comments-v1.1.7...comments-v1.1.8) (2026-11-04)


### Bug Fixes

* bump non-breaking dependencies to latest ([#733](https://github.com/versini-org/node-cli/issues/733)) ([4c4706c](https://github.com/versini-org/node-cli/commit/4c4706cbf2678985eae62242a69481ab60148d4a))

## [1.1.7](https://github.com/versini-org/node-cli/compare/comments-v1.1.6...comments-v1.1.7) (2026-11-01)


### Bug Fixes

* **comments:** keep list items, blank-line paragraphs and (?: lines in merged comments ([#729](https://github.com/versini-org/node-cli/issues/729)) ([6edb9b5](https://github.com/versini-org/node-cli/commit/6edb9b5444acf6c50d7aa216637dc3156d66d90b))
* **comments:** keep runs of spaces and tabs inside inline code when reflowing ([#732](https://github.com/versini-org/node-cli/issues/732)) ([67e2547](https://github.com/versini-org/node-cli/commit/67e254787e0299217db4282d9b97358292d2c182))

## [1.1.6](https://github.com/versini-org/node-cli/compare/comments-v1.1.5...comments-v1.1.6) (2026-10-31)


### Bug Fixes

* **comments:** keep a NOTE paragraph whole instead of splitting it after its first sentence ([#726](https://github.com/versini-org/node-cli/issues/726)) ([21542f7](https://github.com/versini-org/node-cli/commit/21542f7a4ba90642897376aea3048d8c8de7817e))

## [1.1.5](https://github.com/versini-org/node-cli/compare/comments-v1.1.4...comments-v1.1.5) (2026-10-23)


### Bug Fixes

* **comments:** make reflow settle in one pass and keep URLs and sentences intact ([#715](https://github.com/versini-org/node-cli/issues/715)) ([ba55900](https://github.com/versini-org/node-cli/commit/ba55900e5a2810337ba6db70464af6a4f0a807e8))

## [1.1.4](https://github.com/versini-org/node-cli/compare/comments-v1.1.3...comments-v1.1.4) (2026-10-19)


### Bug Fixes

* **deps:** bump boxen to 9, pretty-ms to 10, and vitest to 5 ([#699](https://github.com/versini-org/node-cli/issues/699)) ([8bf360d](https://github.com/versini-org/node-cli/commit/8bf360d1bb8baf62da8962a5cee3d8275f3a223a))

## [1.1.3](https://github.com/versini-org/node-cli/compare/comments-v1.1.2...comments-v1.1.3) (2026-10-17)


### Bug Fixes

* bump non-breaking dependencies to latest ([#689](https://github.com/versini-org/node-cli/issues/689)) ([d35be1b](https://github.com/versini-org/node-cli/commit/d35be1bec82b1ae5cd440656bf2d84cec0a487e9))

## [1.1.2](https://github.com/versini-org/node-cli/compare/comments-v1.1.1...comments-v1.1.2) (2026-09-11)


### Bug Fixes

* **comments:** keep CSS at-rules like [@keyframes](https://github.com/keyframes) inline instead of treating them as JSDoc tags ([#672](https://github.com/versini-org/node-cli/issues/672)) ([e0e04b2](https://github.com/versini-org/node-cli/commit/e0e04b28aae05abc86fe8ebc8f3eb6edc2ad17ae))

## [1.1.1](https://github.com/versini-org/node-cli/compare/comments-v1.1.0...comments-v1.1.1) (2026-08-19)


### Bug Fixes

* bump non-breaking dependencies to latest ([#655](https://github.com/versini-org/node-cli/issues/655)) ([e25852c](https://github.com/versini-org/node-cli/commit/e25852caf161b6f783e6cd382ae279adb671c02f))

## [1.1.0](https://github.com/versini-org/node-cli/compare/comments-v1.0.0...comments-v1.1.0) (2026-07-23)


### Features

* migrate to TypeScript 6.0 ([#611](https://github.com/versini-org/node-cli/issues/611)) ([c72b2d8](https://github.com/versini-org/node-cli/commit/c72b2d83b21fbd61101ba6d2776c82c7b27887d9))

## [1.0.0](https://github.com/versini-org/node-cli/compare/comments-v0.2.15...comments-v1.0.0) (2026-07-21)


### ⚠ BREAKING CHANGES

* all @node-cli/* packages now require Node.js 22 or later.

### Features

* declare real engines.node across all packages ([#603](https://github.com/versini-org/node-cli/issues/603)) ([7d2859e](https://github.com/versini-org/node-cli/commit/7d2859ecd06c90373714f4fa73b689c0b3b92c6e))

## [0.2.15](https://github.com/versini-org/node-cli/compare/comments-v0.2.14...comments-v0.2.15) (2026-07-10)


### Bug Fixes

* bump non-breaking dependencies to latest ([#590](https://github.com/versini-org/node-cli/issues/590)) ([760fb3d](https://github.com/versini-org/node-cli/commit/760fb3d1c9b3f6bd9e335960c69437ff4e1205a6))

## [0.2.14](https://github.com/versini-org/node-cli/compare/comments-v0.2.13...comments-v0.2.14) (2026-06-27)


### Bug Fixes

* bump non-breaking dependencies to latest ([#577](https://github.com/versini-org/node-cli/issues/577)) ([3f6c9a3](https://github.com/versini-org/node-cli/commit/3f6c9a3a712b7e77ff23162a3177efa39bf1ee12))

## [0.2.13](https://github.com/versini-org/node-cli/compare/comments-v0.2.12...comments-v0.2.13) (2026-05-30)


### Bug Fixes

* **comments:** prevent scoped package names from corrupting wrapped prose ([#562](https://github.com/versini-org/node-cli/issues/562)) ([52ba9d9](https://github.com/versini-org/node-cli/commit/52ba9d9d5b083c04a8b999ae3c284c0f093115a9))

## [0.2.12](https://github.com/versini-org/node-cli/compare/comments-v0.2.11...comments-v0.2.12) (2026-05-30)


### Bug Fixes

* bump non-breaking dependencies to latest ([#560](https://github.com/versini-org/node-cli/issues/560)) ([dee2e10](https://github.com/versini-org/node-cli/commit/dee2e10641ef0ac9b41a1d0de280de766a913f12))

## [0.2.11](https://github.com/versini-org/node-cli/compare/comments-v0.2.10...comments-v0.2.11) (2026-04-06)


### Bug Fixes

* bump non-breaking dependencies to latest ([#547](https://github.com/versini-org/node-cli/issues/547)) ([9bf12ea](https://github.com/versini-org/node-cli/commit/9bf12eab2a0a2a3dfdf3b06c27875f9e2eec2bea))

## [0.2.10](https://github.com/versini-org/node-cli/compare/comments-v0.2.9...comments-v0.2.10) (2026-03-26)


### Bug Fixes

* bump non-breaking dependencies to latest ([#539](https://github.com/versini-org/node-cli/issues/539)) ([b929db5](https://github.com/versini-org/node-cli/commit/b929db5fb8cf42b97835deea6b287667a216a3b2))

## [0.2.9](https://github.com/versini-org/node-cli/compare/comments-v0.2.8...comments-v0.2.9) (2026-01-31)


### Bug Fixes

* bump non-breaking dependencies to latest ([#476](https://github.com/versini-org/node-cli/issues/476)) ([91d691f](https://github.com/versini-org/node-cli/commit/91d691fff930afc02144bfda9545b9374364b149))

## [0.2.8](https://github.com/versini-org/node-cli/compare/comments-v0.2.7...comments-v0.2.8) (2026-01-04)


### Bug Fixes

* **comments:** Improve handling of linter and tool directive comments ([#459](https://github.com/versini-org/node-cli/issues/459)) ([0960038](https://github.com/versini-org/node-cli/commit/096003826471508d839f2ec3346bb12b1a73b7fe))

## [0.2.7](https://github.com/versini-org/node-cli/compare/comments-v0.2.6...comments-v0.2.7) (2025-12-24)


### Bug Fixes

* bump breaking dependencies to latest ([#451](https://github.com/versini-org/node-cli/issues/451)) ([efb2f08](https://github.com/versini-org/node-cli/commit/efb2f084a937095242dbf23a1ae21399a9654ae4))

## [0.2.6](https://github.com/versini-org/node-cli/compare/comments-v0.2.5...comments-v0.2.6) (2025-08-27)


### Bug Fixes

* improve merging of line comments after comma-ending lines ([#425](https://github.com/versini-org/node-cli/issues/425)) ([3fb535e](https://github.com/versini-org/node-cli/commit/3fb535e9a6e977e935bd28a64f8a97a6b17a63d0))

## [0.2.5](https://github.com/versini-org/node-cli/compare/comments-v0.2.4...comments-v0.2.5) (2025-08-24)


### Bug Fixes

* improve handling of NOTE sentences in comments ([#419](https://github.com/versini-org/node-cli/issues/419)) ([ad397a1](https://github.com/versini-org/node-cli/commit/ad397a1cf28a681c3bbf80de0d6e447aeb3e0a40))
* improve NOTE line punctuation handling in JSDoc ([#422](https://github.com/versini-org/node-cli/issues/422)) ([0e7ac17](https://github.com/versini-org/node-cli/commit/0e7ac17e5ca7b3b0e005ffd3074463dba0ccc518))
* lower threshold for merging line comments to JSDoc ([#421](https://github.com/versini-org/node-cli/issues/421)) ([e029a6d](https://github.com/versini-org/node-cli/commit/e029a6dc88c62ea83807f14d7d2707c478f7b59f))

## [0.2.4](https://github.com/versini-org/node-cli/compare/comments-v0.2.3...comments-v0.2.4) (2025-08-24)


### Bug Fixes

* update workspace dependencies to use wildcard ([#417](https://github.com/versini-org/node-cli/issues/417)) ([e258ee8](https://github.com/versini-org/node-cli/commit/e258ee8a8ee0ca101b3d3ac4670980543e2a7cdb))

## [0.2.3](https://github.com/versini-org/node-cli/compare/comments-v0.2.2...comments-v0.2.3) (2025-08-24)


### Bug Fixes

* remove trailing space on blank lines in code fences ([#415](https://github.com/versini-org/node-cli/issues/415)) ([7de1d66](https://github.com/versini-org/node-cli/commit/7de1d665368b4a22f4a265943876c8e98dda55a3))

## [0.2.2](https://github.com/versini-org/node-cli/compare/comments-v0.2.1...comments-v0.2.2) (2025-08-24)


### Bug Fixes

* ensure space before closing JSDoc delimiter - take 2 ([#413](https://github.com/versini-org/node-cli/issues/413)) ([140f27d](https://github.com/versini-org/node-cli/commit/140f27d4710c8d0acdac29f1087e03476863b601))

## [0.2.1](https://github.com/versini-org/node-cli/compare/comments-v0.2.0...comments-v0.2.1) (2025-08-24)


### Bug Fixes

* align JSDoc closing delimiter formatting ([#411](https://github.com/versini-org/node-cli/issues/411)) ([ad46e7e](https://github.com/versini-org/node-cli/commit/ad46e7e89d2c7d0c4bd5dc7818662f771a64fbcd))

## [0.2.0](https://github.com/versini-org/node-cli/compare/comments-v0.1.0...comments-v0.2.0) (2025-08-23)


### Features

* add comments cli tool for js doc reflow and normalization ([#405](https://github.com/versini-org/node-cli/issues/405)) ([8fa2b00](https://github.com/versini-org/node-cli/commit/8fa2b0048fd24b0278b446a9291fb78506041c05))


### Bug Fixes

* improve heading detection for comment transformation ([#409](https://github.com/versini-org/node-cli/issues/409)) ([604056f](https://github.com/versini-org/node-cli/commit/604056f702290a432b7c40ace0905f25dc8c72a1))
* refactor glob matching to use micromatch ([#408](https://github.com/versini-org/node-cli/issues/408)) ([17f9e5b](https://github.com/versini-org/node-cli/commit/17f9e5b493f3c25614ae095594e239fb41c60fb6))
