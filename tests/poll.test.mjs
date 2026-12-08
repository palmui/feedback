import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePollResults,canVoteInPoll} from '../dist/index.js';
const options=(...votes)=>votes.map((count,index)=>({id:String(index),label:String(index),votes:count}));
test('poll allocates largest remainders deterministically, zero and invalid votes remain zero',()=>{
  const result=calculatePollResults(options(1,1,1,0,-1,1.5,NaN,Infinity),'1');
  assert.deepEqual(result.rows.map(row=>row.percentage),[34,33,33,0,0,0,0,0]);
  assert.equal(result.total,3);assert.equal(result.totalExact,3n);
  assert.equal(result.rows[1].selected,true);
  assert.deepEqual(calculatePollResults(options(0,0)).rows.map(row=>row.percentage),[0,0]);
});
test('poll totals and integer rounding remain exact beyond the safe integer sum',()=>{
  const n=Number.MAX_SAFE_INTEGER;
  const result=calculatePollResults(options(n,n,n-1));
  assert.equal(result.totalExact,BigInt(n)*3n-1n);
  assert.deepEqual(result.rows.map(row=>row.percentage),[34,33,33]);
  assert.equal(result.rows.reduce((sum,row)=>sum+row.percentage,0),100);
});
test('poll prevents voting on results, pending, disabled and selected options',()=>{
  const option={id:'a',label:'A'};
  assert.equal(canVoteInPoll({},null,option),true);
  for(const props of [{pending:true},{disabled:true},{showResults:true}])assert.equal(canVoteInPoll(props,null,option),false);
  assert.equal(canVoteInPoll({},'b',option),false);assert.equal(canVoteInPoll({},null,{...option,disabled:true}),false);
});

test('poll refuses ambiguous option identities in shared calculations',()=>{
 const duplicate=[{id:'one',label:'One',votes:1},{id:'one',label:'Other',votes:2}];
 assert.throws(()=>calculatePollResults(duplicate,'one'),TypeError);
 assert.throws(()=>calculatePollResults(new Array(2)),TypeError);
});
