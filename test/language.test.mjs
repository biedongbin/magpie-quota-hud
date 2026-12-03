import test from 'node:test';
import assert from 'node:assert/strict';
import { languageForTag } from '../server/paths.mjs';

test('maps system and Magpie language tags to the five interfaces', () => {
  assert.equal(languageForTag('zh-Hans-CN'), 'zh');
  assert.equal(languageForTag('zh_CN'), 'zh');
  assert.equal(languageForTag('zh-Hant-TW'), 'zh-TW');
  assert.equal(languageForTag('zh_TW'), 'zh-TW');
  assert.equal(languageForTag('zh-HK'), 'zh-TW');
  assert.equal(languageForTag('ja-JP'), 'ja');
  assert.equal(languageForTag('de-DE'), 'de');
  assert.equal(languageForTag('en-US'), 'en');
  assert.equal(languageForTag('C.UTF-8'), 'en');
  assert.equal(languageForTag(''), 'en');
});
