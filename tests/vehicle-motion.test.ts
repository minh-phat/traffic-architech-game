import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleMotionState } from '../src/vehicle-motion';

test('a stopped braking vehicle is stationary, and reverse uses speed magnitude',()=>{
  assert.equal(vehicleMotionState({speed:0,velocity:0,braking:true,acceleration:-5}),'stationary');
  assert.equal(vehicleMotionState({speed:1,velocity:-1,acceleration:1}),'accelerating');
  assert.equal(vehicleMotionState({speed:1,velocity:-1,acceleration:-.3}),'slowing');
  assert.equal(vehicleMotionState({speed:1,velocity:-1,acceleration:-1}),'braking');
  assert.equal(vehicleMotionState({speed:1,velocity:-1,acceleration:.01}),'steady');
});
