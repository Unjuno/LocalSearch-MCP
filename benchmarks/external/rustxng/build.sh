#!/bin/sh
# The generated derivative is subject to RustXNG AGPL-3.0-or-later. Keep it local.
# Build independent executables in a fresh directory. Do not run in a deployed site.
set -eu
rev=dc1030f397aa38bdd9b683b503f0b235c825b3ab
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
dest=${1:?usage: build.sh NEW_OUTPUT_DIRECTORY [LOCAL_UPSTREAM_CLONE]}
mkdir -- "$dest"
dest=$(cd -- "$dest" && pwd)
if [ "$#" -eq 2 ]; then
    repo=$2
else
    repo="$dest/upstream"
    git init --quiet "$repo"
    git -C "$repo" fetch --depth=1 https://github.com/RustXNG/RustXNG.git "$rev"
fi
test "$(git -C "$repo" rev-parse --verify "$rev^{commit}")" = "$rev"
mkdir "$dest/source"
git -C "$repo" archive --format=tar -o "$dest/src.tar" "$rev"
tar xf "$dest/src.tar" -C "$dest/source"
cd "$dest/source"
cp "$here/replay.rs" "$here/localindex.rs" examples/
# Local access shims only. No scoring function changes. merge_item pre-increments
# a zero-based counter, so receiving engine position p requires passing p - 1.
cat >>src/results/mod.rs <<'RUST'
impl ResultContainer {
    pub fn bench_insert(&mut self, engine: &str, position: u32, item: EngineItem) {
        let mut before = position.checked_sub(1).expect("1-based rank");
        self.merge_item(engine, 1.0, item, 0, &mut before);
        assert_eq!(before, position, "invalid candidate url");
    }
    pub fn bench_diversify(self, cap: usize, query: &str, analysis: &crate::query::QueryUnderstanding)
        -> Vec<SearchResult>
    {
        diversify_for_query(self.into_ordered(), cap, query, analysis)
    }
}
RUST
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$dest/target}"
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0
cargo build --locked --example replay --example localindex
cp "$CARGO_TARGET_DIR/debug/examples/replay" "$CARGO_TARGET_DIR/debug/examples/localindex" "$dest/"
