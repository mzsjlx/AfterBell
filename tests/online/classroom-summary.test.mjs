import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendance, lectureTitle, pacePercent } from '../../src/online/classroom-summary.ts';

const round = (round,good,fast,slow) => ({round,good,fast,slow,mine:null});

test('class feedback uses the archive cutoff and weights every response equally', () => {
  // Rounding 23 / 40 * 100 in JS would yield 57 instead of SQL ROUND(57.5).
  assert.equal(pacePercent([round(1,23,13,4)]),58);
  assert.equal(pacePercent([round(1,3,0,0),round(2,20,10,7)]),58);
  assert.equal(pacePercent([round(1,7,1,0)]),88);
});

test('no feedback, no positive feedback and unanimous votes remain distinct', () => {
  assert.equal(pacePercent([]),null);
  assert.equal(pacePercent([round(1,0,0,0)]),null);
  assert.equal(pacePercent([round(1,0,2,3)]),0);
  assert.equal(pacePercent([round(1,4,0,0)]),100);
});

test('a rejected makeup is neither a missing record nor an absence without a request', () => {
  assert.deepEqual([undefined,'absent','pending','rejected','present'].map(attendance),
    ['考勤未记录','未签到','待审批','补签未通过','已出勤']);
});

test('archived lessons keep the recorded lecture name and fall back to the course', () => {
  const group = {name:'大学语文',id:'history',groupName:'文学 1 班'};
  assert.equal(lectureTitle({...group,lectureNo:5,lectureTitle:'春日读诗'}),'第 5 讲 · 春日读诗');
  assert.equal(lectureTitle({...group,lectureNo:5}),'第 5 讲 · 大学语文');
  assert.equal(lectureTitle(group),'大学语文');
});
