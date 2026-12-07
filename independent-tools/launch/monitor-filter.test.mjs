import test from 'node:test';import assert from 'node:assert/strict';import {splitRequests,monitorAgents} from './monitor-filter.mjs';
test('exact known agents separated; other traffic not treated as people',()=>assert.deepEqual(splitRequests([{agent:monitorAgents[0],count:20},{agent:'node',count:4},{agent:'Browser',count:6}]),{total:30,knownMonitor:20,unclassified:10,humanVisitors:null}));
test('malformed counts rejected',()=>assert.throws(()=>splitRequests([{agent:'x',count:-1}])));
