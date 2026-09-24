# Kosh build commands (build spec Part 2.3). The names are the contract; milestone exit criteria
# assume them. Rust runs on the host; pnpm is used only under web/.

CARGO ?= cargo
PNPM  ?= pnpm
ARGS  ?=

.PHONY: build test e2e node cli lint fmt proto doc clean

build:
	$(CARGO) build --workspace
	$(PNPM) -C web install --frozen-lockfile
	$(PNPM) -C web build

test:
	$(CARGO) test --workspace
	$(PNPM) -C web test

e2e:
	$(CARGO) test -p kosh-e2e -- --test-threads=1
	$(PNPM) -C web e2e

node:
	$(CARGO) run -p kosh-node -- --config dev/primary.textproto

cli:
	$(CARGO) run -q -p kosh-cli -- $(ARGS)

lint:
	$(CARGO) clippy --workspace --all-targets -- -D warnings
	$(CARGO) fmt --all --check
	$(PNPM) -C web lint

fmt:
	$(CARGO) fmt --all

# kosh-proto's build.rs regenerates the prost code whenever a .proto changes; this forces it.
proto:
	touch proto
	$(CARGO) build -p kosh-proto

doc:
	$(CARGO) doc --workspace --no-deps

clean:
	$(CARGO) clean
	rm -rf web/node_modules web/packages/*/dist web/apps/*/dist
