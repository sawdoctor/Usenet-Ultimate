import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAddonIdentity } from '../src/addon/identity.js';

test('addon identity preserves existing defaults', () => {
  assert.deepEqual(resolveAddonIdentity({},{}), {
    id:'com.usenetultimate.addon',name:'Usenet Ultimate',bingeGroup:'usenetultimate'
  });
});

test('addon identity honors config and environment overrides independently', () => {
  const cfg={addonId:'com.fixture.addon',addonName:'Fixture',bingeGroup:'fixture'};
  assert.deepEqual(resolveAddonIdentity(cfg,{}),{id:'com.fixture.addon',name:'Fixture',bingeGroup:'fixture'});
  assert.deepEqual(resolveAddonIdentity(cfg,{ADDON_ID:'com.env.addon',ADDON_NAME:'Env',BINGE_GROUP:'env'}),{
    id:'com.env.addon',name:'Env',bingeGroup:'env'
  });
  assert.deepEqual(resolveAddonIdentity(cfg,{ADDON_ID:'  ',ADDON_NAME:'Env'}),{
    id:'com.fixture.addon',name:'Env',bingeGroup:'fixture'
  });
});

test('deployment identity is stable for the lifetime of the process', () => {
  const cfg={addonId:'com.fixture.addon',bingeGroup:'fixture'};
  const env={ADDON_NAME:'Fixture'};
  const identity=resolveAddonIdentity(cfg,env);
  cfg.addonId='com.changed.addon';cfg.bingeGroup='changed';env.ADDON_NAME='Changed';
  assert.deepEqual(identity,{id:'com.fixture.addon',name:'Fixture',bingeGroup:'fixture'});
  assert.ok(Object.isFrozen(identity));
});
