// Optional offline two-pass scorer. No document IDs or question judgments in scoring.
use super::{Doc, Plan};
use aho_corasick::AhoCorasick;
use flate2::read::MultiGzDecoder;
use std::fs::File;
use std::io::{BufRead, BufReader};

pub struct Fields {
    idf: Vec<f64>,
    mean: f64,
    ascii: Vec<bool>,
    counts: Vec<[u32; 2]>,
    active: Vec<usize>,
    occurrences: Vec<(usize, usize)>,
}

fn boundary(text: &str, start: usize, end: usize) -> bool {
    let bytes = text.as_bytes();
    (start == 0 || !bytes[start - 1].is_ascii_alphanumeric())
        && (end == bytes.len() || !bytes[end].is_ascii_alphanumeric())
}

pub fn prefix(s: &str) -> &str {
    &s[..s.char_indices().nth(12288).map_or(s.len(), |(i, _)| i)]
}

impl Fields {
    pub fn prepare(
        ac: &AhoCorasick,
        plan: &Plan,
        paths: &[String],
    ) -> Result<Self, Box<dyn std::error::Error>> {
        let ascii: Vec<_> = plan.terms.iter().map(|x| x.0.is_ascii()).collect();
        let mut df = vec![0u64; ascii.len()];
        let mut mark = vec![0u64; ascii.len()];
        let (mut n, mut length) = (0u64, 0u64);
        let mut line = String::new();
        for path in paths {
            let mut reader = BufReader::new(MultiGzDecoder::new(File::open(path)?));
            loop {
                line.clear();
                if reader.read_line(&mut line)? == 0 {
                    break;
                }
                let d: Doc = serde_json::from_str(&line)?;
                let body = prefix(&d.text);
                length += body.chars().count() as u64;
                n += 1;
                for field in [d.title.as_str(), body] {
                    for m in ac.find_overlapping_iter(field) {
                        let i = m.pattern().as_usize();
                        if mark[i] != n && (!ascii[i] || boundary(field, m.start(), m.end())) {
                            mark[i] = n;
                            df[i] += 1;
                        }
                    }
                }
            }
        }
        if n == 0 {
            return Err("empty input".into());
        }
        let idf = df
            .iter()
            .map(|&x| ((n as f64 + 1.) / (x as f64 + 0.5)).ln())
            .collect();
        Ok(Self {
            idf,
            mean: (length as f64 / n as f64).max(1.),
            counts: vec![[0; 2]; ascii.len()],
            ascii,
            active: Vec::new(),
            occurrences: Vec::new(),
        })
    }

    pub fn score(
        &mut self,
        ac: &AhoCorasick,
        plan: &Plan,
        title: &str,
        body: &str,
        scores: &mut [[f64; 2]],
        active: &mut Vec<usize>,
    ) {
        self.occurrences.clear();
        for (j, field) in [title, body].iter().enumerate() {
            for m in ac.find_overlapping_iter(field) {
                let i = m.pattern().as_usize();
                if self.ascii[i] && !boundary(field, m.start(), m.end()) {
                    continue;
                }
                if self.counts[i] == [0, 0] {
                    self.active.push(i);
                }
                self.counts[i][j] += 1;
                if j == 1 {
                    self.occurrences.push((m.start(), i));
                }
            }
        }
        let len = body.chars().count() as f64 / self.mean;
        for i in self.active.drain(..) {
            let [h, t] = std::mem::take(&mut self.counts[i]);
            let weight = self.idf[i] * plan.terms[i].1;
            let tf = 2.2 * f64::from(h) + f64::from(t);
            // Saturated term frequency vs distinct-term coverage with a title bonus.
            let bm = weight * tf * 2.2 / (tf + 1.2 * (0.4 + 0.6 * len));
            let distinct = weight * (if h > 0 { 1.4 } else { 1. }) / (0.85 + 0.15 * len).sqrt();
            for &k in &plan.terms[i].2 {
                let s = &mut scores[k];
                if s[0] == 0. {
                    active.push(k);
                }
                s[0] += bm;
                s[1] += distinct;
            }
        }
    }

    // Prefer a dense 240-character window, with context on both sides.
    pub fn excerpt(&self, body: &str, plan: &Plan, key: usize) -> String {
        if body.chars().nth(300).is_none() {
            return body.to_owned();
        }
        let mut hits: Vec<_> = self
            .occurrences
            .iter()
            .copied()
            .filter(|&(_, i)| plan.terms[i].2.binary_search(&key).is_ok())
            .collect();
        hits.sort_unstable();
        let (mut prev, mut pos, mut left, mut start) = (0, 0, 0, 0);
        let mut seen = std::collections::HashMap::<usize, usize>::new();
        let (mut score, mut best) = (0., 0.);
        for right in 0..hits.len() {
            let (offset, i) = hits[right];
            pos += body[prev..offset].chars().count();
            prev = offset;
            hits[right].0 = pos;
            while hits[left].0 + 240 <= pos {
                let j = hits[left].1;
                let count = seen.get_mut(&j).unwrap();
                *count -= 1;
                if *count == 0 {
                    score -= self.idf[j] * plan.terms[j].1;
                }
                left += 1;
            }
            let count = seen.entry(i).or_default();
            if *count == 0 {
                score += self.idf[i] * plan.terms[i].1;
            }
            *count += 1;
            if score > best + 1e-10 {
                best = score;
                start = hits[left].0.saturating_sub(30);
            }
        }
        let start = start.min(body.chars().count().saturating_sub(300));
        body.chars().skip(start).take(300).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn whole_ascii_word() {
        assert!(!boundary("applications", 0, 3));
        assert!(boundary("夕方 app!", 7, 10));
        assert!(!boundary("map", 1, 3));
    }
    #[test]
    fn window_handles_non_ascii_and_repeats() {
        let s = "甲".repeat(310) + "猫猫 鳥";
        let plan = Plan {
            n: 2,
            depth: 70,
            fields: true,
            terms: vec![("猫".into(), 1., vec![1]), ("鳥".into(), 1., vec![1])],
        };
        let f = Fields {
            idf: vec![1., 1.],
            mean: 1.,
            ascii: vec![false; 2],
            counts: vec![],
            active: vec![],
            occurrences: vec![(930, 0), (933, 0), (937, 1)],
        };
        assert!(f.excerpt(&s, &plan, 1).ends_with("猫猫 鳥"));
        assert_eq!(f.excerpt(&s, &plan, 0), "甲".repeat(300));
    }
}
