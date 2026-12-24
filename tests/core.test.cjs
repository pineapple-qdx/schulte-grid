const test = require('node:test');
const assert = require('node:assert/strict');
const { levels, getLevel, deal, Round, format, validRecord } = require('../src/core.js');

test('共 15 关，每 3 关增加一行一列，并依次减少数字提示', () => {
  assert.equal(levels.length, 15);
  for (let i = 1; i <= 15; i++) {
    const level = getLevel(i);
    assert.equal(level.size, 3 + Math.floor((i - 1) / 3));
    assert.equal(level.count, level.size ** 2);
    assert.equal(level.label, ['淡出', '变淡', '不变'][(i - 1) % 3]);
  }
  for (const id of [0, 16, 1.5, '3', null, NaN]) assert.throws(() => getLevel(id), RangeError);
});

test('不同尺寸随机洗牌后的每个数字只出现一次，且不会与上一盘完全相同', () => {
  let seed = 2023;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const size of [3, 4, 5, 6, 7]) {
    const count = size * size;
    const expected = Array.from({ length: count }, (_, i) => i + 1);
    let previous = [];
    for (let n = 0; n < 500; n++) {
      const current = deal(count, previous, random);
      assert.deepEqual(
        current.slice().sort((a, b) => a - b),
        expected
      );
      assert.notDeepEqual(previous, current);
      assert.notDeepEqual(current, expected);
      previous = current;
    }
    const first = deal(count, [], () => 0.99999);
    assert.notDeepEqual(
      deal(count, first, () => 0.99999),
      first
    );
  }
});

test('每一关都能按序完成，点错、重复、暂停和完成后点击不会跳号或重复结算', () => {
  let t = 0;
  for (const level of levels) {
    const game = new Round(level.id, [], () => t);
    assert.equal(game.state, 'ready');
    assert.equal(game.hit(2), 'miss');
    assert.equal(game.pause(), false);
    t += 9700;
    assert.equal(game.elapsed(), 0);
    assert.equal(game.hit(1), 'hit');
    assert.equal(game.state, 'running');
    assert.equal(game.hit(1), 'miss');
    assert.equal(game.hit(3), 'miss');
    t += 100;
    assert.equal(game.elapsed(), 100);
    assert.equal(game.pause(), true);
    assert.equal(game.pause(), false);
    assert.equal(game.hit(2), 'ignored');
    t += 120000;
    assert.equal(game.elapsed(), 100);
    assert.equal(game.resume(), true);
    assert.equal(game.resume(), false);
    for (let n = 2; n <= level.count; n++) {
      t += 400;
      assert.equal(game.next, n);
      assert.equal(game.hit(n), n === level.count ? 'finished' : 'hit');
      assert.equal(game.hits, n);
    }
    assert.equal(game.state, 'finished');
    assert.equal(game.next, null);
    assert.equal(game.hit(level.count), 'ignored');
    assert.equal(game.pause(), false);
    t += 600;
    assert.equal(game.elapsed(), 100 + 400 * (level.count - 1));
  }
});

test('正计时不设时限，分钟超过两位仍保留实际用时', () => {
  let now = 900;
  const game = new Round(1, [], () => now);
  game.hit(1);
  now += 100 * 60 * 1000 + 19999;
  assert.equal(game.state, 'running');
  for (let i = 2; i <= 9; i++) game.hit(i);
  assert.equal(format(game.time), '100:19.99');
  assert.equal(format(0), '00:00.00');
  assert.equal(format(9), '00:00.00');
  assert.equal(format(10), '00:00.01');
  assert.equal(format(59999), '00:59.99');
  assert.equal(format(60000), '01:00.00');
  assert.equal(format(3600000), '60:00.00');
});

test('只接受有效日期、关卡和非负整数用时', () => {
  assert.ok(validRecord([Date.now(), 15, 169]));
  for (const input of [
    null,
    {},
    '',
    [0, 3, 200],
    [20, 0, 150],
    [20, 16, 2],
    [1, 1, -1],
    [2, 1, '20'],
    [1, 1, 2, 'x'],
  ]) {
    assert.equal(validRecord(input), false);
  }
});
