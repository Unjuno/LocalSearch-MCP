// Build output links RustXNG (AGPL-3.0-or-later). No upstream source or binary is shipped here.
// Input: all documents then all queries. Only document fields reach the index.
use rustxng::localindex::{LocalIndex, Page};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashSet;
use std::io::{self, BufRead, Write};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
enum Input {
    Doc { url: String, title: String, content: String },
    Query { id: Value, query: String },
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args: Vec<_> = std::env::args().skip(1).collect();
    let relaxed = if let Some(i) = args.iter().position(|arg| arg == "--relaxed") {
        args.remove(i);
        true
    } else {
        false
    };
    let limit: usize = match args.as_slice() {
        [] => 10,
        [flag, n] if flag == "--limit" => n.parse()?,
        _ => return Err("usage: localindex [--limit 1..10000] [--relaxed]".into()),
    };
    if !(1..=10_000).contains(&limit) {
        return Err("invalid result count".into());
    }
    let tmp = tempfile::tempdir()?;
    let index = LocalIndex::open_for_write(&tmp.path().join("index"))?;
    let mut urls = HashSet::new();
    let mut frozen = false;
    let mut output = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        match serde_json::from_str(&line?)? {
            Input::Doc { url, title, content } => {
                if frozen || url.is_empty() || !urls.insert(url.clone()) {
                    return Err("invalid, repeated or late document".into());
                }
                index.add(&Page {
                    url: &url, title: &title, body: &content, lang: "", snippet: "",
                })?;
            }
            Input::Query { id, query } => {
                if !frozen {
                    index.commit()?;
                    if urls.is_empty() || index.document_count() != urls.len() as u64 {
                        return Err("index coverage check failed".into());
                    }
                    urls.clear();
                    frozen = true;
                }
                let ranked = if relaxed {
                    index.search_loose(&query, limit)?
                } else {
                    index.search(&query, limit)?
                };
                let hits: Vec<_> = ranked.into_iter().map(|hit| hit.url).collect();
                writeln!(output, "{}", json!({"id":id, "urls":hits}))?;
            }
        }
    }
    if !frozen {
        return Err("no queries".into());
    }
    Ok(())
}
