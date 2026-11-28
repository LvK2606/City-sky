import test from 'node:test';import assert from 'node:assert/strict';import {visibleChunks,summarize,tileAt} from '../Web/wwwroot/core.mjs';
test('chunk boundary and unique keys',()=>{const c=visibleChunks(0,0,3,1);assert.equal(c.length,16);assert.equal(new Set(c.map(x=>x.key)).size,c.length);assert.equal(c[0].key,0);assert.equal(c[0].lod,0);assert.ok(c.every(x=>x.x>=0&&x.z>=0&&x.x<64&&x.z<64))});
test('frame measurement is not mean instantaneous fps',()=>{assert.equal(summarize([10,20,30]).fps,50);assert.equal(summarize([0,NaN]),null)});
test('tile coordinate clamp',()=>assert.deepEqual(tileAt({x:-2,z:3000}),[0,511]));
import {splitMeshAttributes} from '../Web/wwwroot/core.mjs';
test('shader attributes preserve RGB, alpha and surface without mutating source',()=>{const src=new Float32Array([.25,.5,.75,.125,1,0,0,.5]),s=new Float32Array([3,9,4,8]);const v=splitMeshAttributes(src,s,2);assert.deepEqual([...v.colors],[.25,.5,.75,1,1,0,0,1]);assert.deepEqual([...v.alpha],[.125,.5]);assert.deepEqual([...v.surface],[3,4]);assert.equal(src[3],.125);assert.throws(()=>splitMeshAttributes(src,s,3));assert.deepEqual([...splitMeshAttributes(src,undefined,2).surface],[0,0]);});
