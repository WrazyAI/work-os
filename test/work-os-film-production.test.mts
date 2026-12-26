import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { chooseCaptionBox, validateTake } from '../scripts/tutorial-film/quality.mjs';

test('caption placement moves away from the demonstrated control', () => {
  const a = chooseCaptionBox([{x:900,y:600,width:500,height:280}]);
  const b = chooseCaptionBox([{x:0,y:0,width:1000,height:500}]);
  assert.notDeepEqual(a,b);
  for (const [box, subject] of [[a,{x:900,y:600,width:500,height:280}],[b,{x:0,y:0,width:1000,height:500}]]) {
    assert.ok(box.x+box.width<=subject.x || box.x>=subject.x+subject.width || box.y+box.height<=subject.y || box.y>=subject.y+subject.height);
  }
});

test('static overviews cannot pass as completed interactive tutorials', () => {
  assert.throws(()=>validateTake({slug:'insights',actions:[],chapters:[],backendCalls:[],errors:[]}),/interaction/);
});

test('Insights requires three demonstrated ranges and a real scroll', () => {
  const take={slug:'insights',actions:[{type:'click',label:'Today'},{type:'click',label:'7 days'},{type:'click',label:'30 days'}],chapters:[{position:'top-left'},{position:'bottom-right'}],backendCalls:[],errors:[]};
  assert.throws(()=>validateTake(take),/scroll/);
  assert.doesNotThrow(()=>validateTake({...take,actions:[...take.actions,{type:'scroll',distance:700}]}));
});

test('backend contact, errors and unchanging caption placement block publication', () => {
  const take={slug:'settings',actions:[{type:'click'},{type:'click'},{type:'click'}],chapters:[{position:'top-left'},{position:'bottom-right'}],backendCalls:[],errors:[]};
  assert.throws(()=>validateTake({...take,backendCalls:['/api/live']}),/backend/);
  assert.throws(()=>validateTake({...take,errors:['broken']}),/error/);
  assert.throws(()=>validateTake({...take,chapters:[{position:'top-left'}]}),/caption/);
});

test('every film has its own music and the long film has one track per chapter',async()=>{
 const {trackFor,LONG}=await import('../scripts/tutorial-film/score.mjs');
 const {stories}=await import('../scripts/tutorial-film/stories.mjs');
 const timeline=JSON.parse(readFileSync('scripts/tutorial-film/otto-extended.timeline.json','utf8'));
 const tracks=[...Object.keys(stories).map(slug=>trackFor(slug)),...timeline.chapters.map((_chapter:unknown,index:number)=>trackFor(LONG,index))];
 const prints=tracks.map(file=>createHash('sha256').update(readFileSync(file)).digest('hex'));
 assert.equal(tracks.length,18);
 assert.equal(new Set(prints).size,tracks.length,'no two tracks are the same recording');
 assert.throws(()=>trackFor('no-such-film'),/No music/);
});

test('the music knows when Otto speaks in the published long film',()=>{
 const timeline=JSON.parse(readFileSync('scripts/tutorial-film/otto-extended.timeline.json','utf8'));
 const captions=readFileSync('public/site/work-os/tutorials/otto-extended.vtt','utf8');
 const starts=[...captions.matchAll(/^00:(\d\d):(\d\d\.\d{3}) -->/gm)].map(match=>Number(match[1])*60+Number(match[2]));
 assert.equal(timeline.speech.length,2);
 for(const {at,duration} of timeline.speech){assert.ok(starts.some(start=>Math.abs(start-at)<.01));assert.ok(at+duration<timeline.duration);}
});

test('a recap take must bring the GitHub evidence into the actual window',()=>{
 const take={slug:'activity-recaps',actions:[{type:'click'},{type:'click'},{type:'click'}],chapters:[{position:'top-left'},{position:'bottom-left'}],backendCalls:[],errors:[]};
 assert.throws(()=>validateTake(take),/evidence.*viewport/);
 assert.doesNotThrow(()=>validateTake({...take,actions:[...take.actions,{type:'viewport',selector:'.chat-activity-github',fullyVisible:true}]}));
});
