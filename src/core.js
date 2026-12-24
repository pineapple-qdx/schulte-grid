/* 规则、计时、记录校验。此文件不访问 DOM，可直接在 Node 中测试。 */
const Schulte = (() => {
  'use strict';

  const modes = [
    { label: '淡出', detail: '点过的数字会淡出' },
    { label: '变淡', detail: '点过的数字会略微变淡' },
    { label: '不变', detail: '点过的数字保持原样' },
  ];
  const levels = Array.from({ length: 15 }, (_, index) => {
    const size = 3 + Math.floor(index / 3);
    const mode = index % 3;
    return Object.freeze({
      id: index + 1,
      size,
      count: size * size,
      mode,
      label: modes[mode].label,
      detail: modes[mode].detail,
    });
  });

  function getLevel(id) {
    if (!Number.isInteger(id) || !levels[id - 1]) throw new RangeError('关卡编号须在 1–15 以内');
    return levels[id - 1];
  }

  function deal(count, previous = [], random = Math.random) {
    const values = Array.from({ length: count }, (_, i) => i + 1);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    // 避免整盘恰好有序或与上一盘完全相同（包括确定性的测试随机源）。
    const repeats = () => count === previous.length && values.every((n, i) => n === previous[i]);
    const ordered = () => values.every((n, i) => n === i + 1);
    if (ordered() || repeats()) values.push(values.shift());
    if (ordered() || repeats()) values.push(values.shift());
    return values;
  }

  const pad = (value) => String(value).padStart(2, '0');
  function format(ms) {
    const ticks = Math.floor(Math.max(0, ms) / 10);
    return pad(Math.floor(ticks / 6000)) + ':' + pad(Math.floor(ticks / 100) % 60) + '.' + pad(ticks % 100);
  }

  class Round {
    constructor(id, previous = [], now = () => performance.now(), random = Math.random) {
      this.level = getLevel(id);
      this.values = deal(this.level.count, previous, random);
      this.state = 'ready';
      this.hits = 0;
      this.time = 0;
      this.since = 0;
      this.now = now;
    }

    get next() {
      return this.hits === this.level.count ? null : this.hits + 1;
    }

    elapsed() {
      return this.time + (this.state === 'running' ? Math.max(0, this.now() - this.since) : 0);
    }

    hit(number) {
      if (this.state !== 'ready' && this.state !== 'running') return 'ignored';
      if (number !== this.next) return 'miss';
      if (this.state === 'ready') {
        this.since = this.now();
        this.state = 'running';
      }
      this.hits++;
      if (this.hits === this.level.count) {
        this.time = Math.floor(this.elapsed());
        this.state = 'finished';
        return 'finished';
      }
      return 'hit';
    }

    pause() {
      if (this.state !== 'running') return false;
      this.time = this.elapsed();
      this.state = 'paused';
      return true;
    }

    resume() {
      if (this.state !== 'paused') return false;
      this.since = this.now();
      this.state = 'running';
      return true;
    }
  }

  // 记录只保存完成日期、关卡和毫秒数。忽略损坏数据，不把它写入页面。
  function validRecord(value) {
    return (
      Array.isArray(value) &&
      value.length === 3 &&
      Number.isSafeInteger(value[0]) &&
      value[0] > 0 &&
      value[0] < 8640000000000000 &&
      Number.isInteger(value[1]) &&
      value[1] >= 1 &&
      value[1] <= levels.length &&
      Number.isSafeInteger(value[2]) &&
      value[2] >= 0
    );
  }

  return Object.freeze({ modes, levels, getLevel, deal, format, Round, validRecord });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Schulte;
