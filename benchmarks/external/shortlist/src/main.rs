// Streaming candidate generator for large Japanese Wikipedia passage sets.
// stdin contains lexical features only. No question text or qrels are required.
mod fields;
use aho_corasick::{AhoCorasick, AhoCorasickKind};
use flate2::read::MultiGzDecoder;
use serde::Deserialize;
use std::cmp::{Ordering, Reverse};
use std::collections::{BinaryHeap, HashSet};
use std::fs::File;
use std::io::{self, BufRead, BufReader, BufWriter, Write};
use std::rc::Rc;

#[derive(Deserialize)]
struct Plan {
    #[serde(default)]
    fields: bool,
    n: usize,
    depth: usize,
    terms: Vec<(String, f64, Vec<usize>)>,
}

#[derive(Deserialize)]
struct Doc {
    docid: String,
    title: String,
    text: String,
}

struct Hit(f64, usize, Rc<Doc>);
impl Ord for Hit {
    fn cmp(&self, other: &Self) -> Ordering {
        self.0.total_cmp(&other.0).then(other.1.cmp(&self.1))
    }
}
impl PartialOrd for Hit {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}
impl PartialEq for Hit {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other).is_eq()
    }
}
impl Eq for Hit {}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    if std::env::args().nth(1).as_deref() == Some("--fields-version") {
        println!("fields-v1");
        return Ok(());
    }
    let plan: Plan = serde_json::from_reader(io::stdin().lock())?;
    let ac = AhoCorasick::builder()
        .kind(Some(AhoCorasickKind::DFA))
        .ascii_case_insensitive(true)
        .build(plan.terms.iter().map(|x| &x.0))?;
    let mut hits: Vec<BinaryHeap<Reverse<Hit>>> =
        (0..2 * plan.n).map(|_| BinaryHeap::new()).collect();
    let mut ids = HashSet::with_capacity(7_100_000);
    let mut scores = vec![[0f64; 2]; plan.n];
    let mut matched = vec![0; plan.terms.len()];
    let mut active = Vec::new();
    let mut line = String::new();
    let mut args = std::env::args().skip(1);
    let mut inventory = BufWriter::new(File::create_new(args.next().ok_or("need inventory")?)?);
    let paths: Vec<_> = args.collect();
    let mut fields = if plan.fields {
        Some(fields::Fields::prepare(&ac, &plan, &paths)?)
    } else {
        None
    };
    for path in paths {
        let mut reader = BufReader::new(MultiGzDecoder::new(File::open(path)?));
        loop {
            line.clear();
            if reader.read_line(&mut line)? == 0 {
                break;
            }
            let doc: Doc = serde_json::from_str(&line)?;
            if doc.docid.is_empty()
                || doc.docid.contains(['\n', '\r'])
                || !ids.insert(doc.docid.clone())
            {
                return Err("bad document key".into());
            }
            writeln!(inventory, "{}", doc.docid)?;
            let row = ids.len();
            let text;
            if let Some(f) = fields.as_mut() {
                text = fields::prefix(&doc.text);
                f.score(&ac, &plan, &doc.title, text, &mut scores, &mut active);
            } else {
                let end = doc
                    .text
                    .char_indices()
                    .nth(4096)
                    .map_or(doc.text.len(), |(i, _)| i);
                text = &doc.text[..end];
                for (lane, field) in [doc.title.as_str(), text].into_iter().enumerate() {
                    let marker = 2 * row + lane;
                    for m in ac.find_overlapping_iter(field) {
                        let ix = m.pattern().as_usize();
                        if matched[ix] == marker {
                            continue;
                        }
                        matched[ix] = marker;
                        let (_, w, keys) = &plan.terms[ix];
                        for &k in keys {
                            let s = &mut scores[k];
                            if s[0] == 0. {
                                active.push(k);
                            }
                            s[0] += w * if lane == 0 { 3. } else { 1. };
                            s[1] += w;
                        }
                    }
                }
            }
            let factor = if plan.fields {
                1.
            } else {
                1. / ((100 + text.chars().count()) as f64).sqrt()
            };
            let mut current = None;
            for k in active.drain(..) {
                if plan.fields {
                    current = None;
                }
                let [a, b] = std::mem::take(&mut scores[k]);
                for (lane, score) in [a, b * factor].into_iter().enumerate() {
                    let h = &mut hits[2 * k + lane];
                    if h.len() == plan.depth {
                        if score <= h.peek().unwrap().0.0 {
                            continue;
                        }
                        h.pop();
                    }
                    let d = current.get_or_insert_with(|| {
                        Rc::new(Doc {
                            docid: doc.docid.clone(),
                            title: doc.title.chars().take(170).collect(),
                            text: fields.as_ref().map_or_else(
                                || text.chars().take(330).collect(),
                                |f| f.excerpt(text, &plan, k),
                            ),
                        })
                    });
                    h.push(Reverse(Hit(score, row, Rc::clone(d))));
                }
            }
            if row % 500000 == 0 {
                eprintln!("Scanned {row}");
            }
        }
    }
    inventory.flush()?;
    let mut out = BufWriter::new(io::stdout().lock());
    for heap in hits {
        let lane: Vec<_> = heap
            .into_sorted_vec()
            .into_iter()
            .map(|Reverse(Hit(_, _, d))| d)
            .collect();
        let rows: Vec<_> = lane.iter().map(|x| (&x.docid, &x.title, &x.text)).collect();
        serde_json::to_writer(&mut out, &rows)?;
        writeln!(out)?;
    }
    writeln!(out, "{}", ids.len())?;
    Ok(())
}
