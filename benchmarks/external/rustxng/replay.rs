// Build output links RustXNG (AGPL-3.0-or-later). No upstream source or binary is shipped here.
// Offline RustXNG adapter only. No queries or judgments are embedded here.
use rustxng::{
    Settings,
    engine::EngineItem,
    query::QueryUnderstanding,
    results::{DedupPolicy, RankingOptions, ResultContainer, SearchResult, query_terms},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashSet;
use std::io::{self, BufRead, Write};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Record {
    id: Value,
    query: String,
    results: Vec<Hit>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Hit {
    url: String,
    title: String,
    content: String,
    engine: String,
    position: u32,
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let settings = Settings::defaults().search;
    let options = RankingOptions {
        relevance: settings.relevance_weight,
        authority: settings.authority_weight,
        consensus: settings.consensus_weight,
        text_match: settings.text_match_weight,
    };
    let mut output = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let Record { id, query, results } = serde_json::from_str(&line?)?;
        let mut container = ResultContainer::new();
        container.set_dedup(DedupPolicy {
            url_variants: settings.dedup_fuzzy,
            near_duplicates: settings.dedup_fuzzy,
        });
        let mut positions = HashSet::new();
        for hit in results {
            if hit.engine.is_empty() || hit.position == 0 || !positions.insert((hit.engine.clone(), hit.position)) {
                return Err("invalid or repeated source position".into());
            }
            let result = SearchResult::new(hit.url, hit.title).with_content(hit.content);
            container.bench_insert(&hit.engine, hit.position, EngineItem::result(result));
        }
        let analysis = QueryUnderstanding::analyze(&query);
        container.close_with_understanding(
            |_| 1.0, &query_terms(&query), &query, &options, Some(&analysis), |_, _| {},
        );
        let ranked = container.bench_diversify(settings.max_results_per_domain, &query, &analysis);
        let urls: Vec<_> = ranked.into_iter().map(|hit| hit.url).collect();
        writeln!(output, "{}", json!({"id":id, "urls":urls}))?;
    }
    Ok(())
}
