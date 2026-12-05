import assert from "node:assert/strict";
import {test} from "node:test";
import {checkDigest,rangePrefix} from "../src/exposure/range.ts";

const digest="a1b2c3"+"D".repeat(34);
const catalogue=[{name:"SampleIncident", title:"Example shop", date:"2024-04-30", dataClasses:["Email addresses"]}];
const unrelated={hashSuffix:"F".repeat(34),websites:["NeverDisplayThis"]};
const matched={hashSuffix:"d".repeat(34),websites:["SampleIncident","SecondSample","SampleIncident"]};
const transport=(body,status=200)=>async ()=>({status,body});

test("breach range only requests a six-character prefix and discards unrelated rows",async ()=>{
  const seen=[];
  const result=await checkDigest(digest,catalogue,async prefix=>{seen.push(prefix);return {status:200,body:[unrelated,matched]};});
  assert.deepEqual(seen,["A1B2C3"]);
  assert.equal(result.state,"matches");
  assert.deepEqual(result.breaches,[catalogue[0],{name:"SecondSample",title:"SecondSample",date:"",dataClasses:[]}]);
  assert.doesNotMatch(JSON.stringify(result),/NeverDisplayThis|DDDD/u);
});

test("breach range separates no public match from provider errors and malformed responses",async ()=>{
  assert.equal(rangePrefix("user@example.invalid"),null);
  assert.deepEqual(await checkDigest(digest,catalogue),{state:"unavailable",reason:"not-configured"});
  assert.deepEqual(await checkDigest(digest,catalogue,transport([])),{state:"no-public-match"});
  assert.deepEqual(await checkDigest(digest,catalogue,transport(undefined,404)),{state:"no-public-match"});
  assert.deepEqual(await checkDigest(digest,catalogue,transport(undefined,429)),{state:"unavailable",reason:"rate-limited"});
  assert.deepEqual(await checkDigest(digest,catalogue,transport(undefined,403)),{state:"unavailable",reason:"provider-refused"});
  for(const malformed of [{},[null],[matched,matched],[{...matched,websites:["<script>"]}],[{...matched,websites:[]}]]){
    assert.deepEqual(await checkDigest(digest,catalogue,transport(malformed)),{state:"unavailable",reason:"invalid-response"});
  }
});
