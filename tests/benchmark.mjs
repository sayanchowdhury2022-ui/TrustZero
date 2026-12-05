import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { analyze } from "../src/engine/index.ts";

// Unit fixtures were used during rule development. These separately authored labels
// model whether caution is warranted in the scenario, including difficult exceptions.
const rows = readFileSync(new URL("./held-out.jsonl",import.meta.url),"utf8").trim().split(/\r?\n/u).map(line => JSON.parse(line));
assert.ok(rows.length >= 150);
assert.equal(new Set(rows.map(row => JSON.stringify(row.input))).size, rows.length);
const metrics = new Map();
function add(name, outcome) {
  if (!metrics.has(name)) metrics.set(name,{ TP:0,TN:0,FP:0,FN:0,abstain:0 });
  metrics.get(name)[outcome]++;
}
const start = performance.now();
for (const { input, expected, category, language } of rows) {
  const result = analyze(input);
  const score = result.ok ? result.report.score : null;
  const predicted = score !== null && score >= 20;
  const outcome = score === null ? "abstain" : expected === "flag" ? (predicted ? "TP" : "FN") : (predicted ? "FP" : "TN");
  for (const key of ["all","category/"+category,"language/"+language]) add(key,outcome);
}
console.log("cases",rows.length,"elapsed ms",(performance.now()-start).toFixed(2),"threshold 20");
for (const [name,m] of metrics) console.log(name,JSON.stringify(m));
const {TP,FP,FN} = metrics.get("all");
console.log("Precision", (TP/(TP+FP)).toFixed(3), "Recall", (TP/(TP+FN)).toFixed(3),"F1",(2*TP/(2*TP+FP+FN)).toFixed(3));
