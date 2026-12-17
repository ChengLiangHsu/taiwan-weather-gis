import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadTS } from './load-ts.mjs';

const storage = loadTS('../lib/db.ts');
const normalize = loadTS('../lib/cwa/normalize.ts');
let directory, filename, previousPath;
beforeEach(() => {
  previousPath = process.env.WEATHER_DB_PATH;
  directory = mkdtempSync(join(tmpdir(), 'weather-sqlite-tests-'));
  filename = join(directory, 'test.db');
  process.env.WEATHER_DB_PATH = filename;
});
afterEach(() => {
  if (previousPath === undefined) delete process.env.WEATHER_DB_PATH;
  else process.env.WEATHER_DB_PATH = previousPath;
  rmSync(directory, { recursive: true, force: true });
});
function inspect(fn) {
  const db = new DatabaseSync(filename);
  try { return fn(db); } finally { db.close(); }
}
// 僅供測試的合成資料，所有寫入都在獨立 /tmp 資料庫。
function weather(county = '臺中市') {
  return normalize.normalizeCWALocation({ locationName: county, weatherElement: [] });
}
function route(client) {
  return loadTS('../app/api/weather/route.ts', {
    '@/lib/cwa/client': client,
    '@/lib/cwa/normalize': normalize,
    '@/lib/db': storage,
  }).GET;
}
const request = { nextUrl: new URL('http://localhost/api/weather'), headers: new Headers() };
const fail = async () => { throw new Error('upstream unavailable'); };

test('SQLite 實際落盤、保留 null 與真實零值、重複同步不增加列數', () => {
  const data = weather();
  data.current.rainProb = 0;
  assert.deepEqual(storage.saveAndReadOfficialWeather({ '臺中市': data }, 'F-D0047-091', 'A-B0062-001'), { '臺中市': data });
  inspect(db => {
    const row = db.prepare('SELECT * FROM official_weather').get();
    assert.equal(row.forecast_dataset, 'F-D0047-091');
    assert.equal(row.sun_dataset, 'A-B0062-001');
    assert.equal(row.fetched_at, data.updatedAt);
    assert.equal(JSON.parse(row.data_json).current.aqi, null);
    assert.equal(JSON.parse(row.data_json).current.rainProb, 0);
  });
  data.current.rainProb = null;
  const result = storage.saveAndReadOfficialWeather({ '臺中市': data }, 'F-C0032-001', null);
  assert.equal(result['臺中市'].current.rainProb, null);
  inspect(db => {
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM official_weather').get().count, 1);
    assert.equal(db.prepare('SELECT sun_dataset FROM official_weather').get().sun_dataset, null);
  });
});

test('不搬移舊模擬快取，且不回傳本次官方缺少的舊縣市', () => {
  inspect(db => {
    db.exec('CREATE TABLE weather_cache (county TEXT PRIMARY KEY, data_json TEXT, updated_at INTEGER)');
    db.prepare('INSERT INTO weather_cache VALUES (?, ?, ?)').run('臺中市', JSON.stringify({ current: { aqi: 35, temp: 99 } }), Date.now());
  });
  storage.saveAndReadOfficialWeather({ '臺北市': weather('臺北市') }, 'F-D0047-091', null);
  const result = storage.saveAndReadOfficialWeather({ '臺中市': weather() }, 'F-D0047-091', null);
  assert.deepEqual(Object.keys(result), ['臺中市']);
  assert.equal(result['臺中市'].current.temp, null);
  assert.equal(result['臺中市'].current.aqi, null);
  inspect(db => assert.equal(db.prepare('SELECT COUNT(*) AS count FROM weather_cache').get().count, 1));
});

test('SQLite 回傳的是 SQL 讀回值，而非原記憶體物件', () => {
  storage.saveAndReadOfficialWeather({}, 'F-D0047-091', null);
  inspect(db => db.exec(`CREATE TRIGGER test_readback AFTER INSERT ON official_weather BEGIN
    UPDATE official_weather SET data_json = json_set(data_json, '$.updatedAt', 'SQL readback proof') WHERE county = NEW.county;
  END`));
  const result = storage.saveAndReadOfficialWeather({ '臺中市': weather() }, 'F-D0047-091', null);
  assert.equal(result['臺中市'].updatedAt, 'SQL readback proof');
});

test('整批交易失敗會 rollback，不保留部分更新', () => {
  const old = weather();
  storage.saveAndReadOfficialWeather({ '臺中市': old }, 'F-D0047-091', null);
  inspect(db => db.exec(`CREATE TRIGGER test_failure BEFORE INSERT ON official_weather WHEN NEW.county = '臺北市'
    BEGIN SELECT RAISE(ABORT, 'test write failure'); END`));
  const changed = weather();
  changed.current.rainProb = 0;
  assert.throws(() => storage.saveAndReadOfficialWeather({ '臺中市': changed, '臺北市': weather('臺北市') }, 'F-D0047-091', null));
  inspect(db => {
    const rows = db.prepare('SELECT data_json FROM official_weather').all();
    assert.equal(rows.length, 1);
    assert.deepEqual(JSON.parse(rows[0].data_json), old);
  });
});

test('官方失敗即使 SQLite 有舊資料也回傳 503', async () => {
  storage.saveAndReadOfficialWeather({ '臺中市': weather() }, 'F-D0047-091', null);
  const response = await route({ fetchCWAWeekForecast: fail, fetchCWA36hForecast: fail, fetchCWASunriseSunset: fail })(request);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).data, undefined);
});

test('36 小時備援覆寫舊一週資料，缺日出日沒也不挪用舊值', async () => {
  const old = weather();
  old.current.sunrise = '05:00';
  old.weekly = [{ date: 'old-week' }];
  storage.saveAndReadOfficialWeather({ '臺中市': old }, 'F-D0047-091', 'A-B0062-001');
  const response = await route({
    fetchCWAWeekForecast: fail,
    fetchCWA36hForecast: async () => [{ locationName: '臺中市', weatherElement: [] }],
    fetchCWASunriseSunset: fail,
  })(request);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.storage, 'sqlite');
  assert.equal(body.source, 'cwa-live');
  assert.equal(body.warnings.length, 2);
  assert.deepEqual(body.data['臺中市'].weekly, []);
  assert.equal(body.data['臺中市'].current.sunrise, null);
  inspect(db => assert.equal(db.prepare('SELECT forecast_dataset FROM official_weather').get().forecast_dataset, 'F-C0032-001'));
});

test('SQLite 無法寫入時回傳 503，不假裝完成持久化', async () => {
  process.env.WEATHER_DB_PATH = join(directory, 'missing-directory', 'test.db');
  const response = await route({
    fetchCWAWeekForecast: async () => [{ LocationName: '臺中市', WeatherElement: [] }],
    fetchCWASunriseSunset: async () => ({}),
  })(request);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.code, 'WEATHER_STORAGE_UNAVAILABLE');
  assert.equal(body.data, undefined);
});

test('county 使用原型屬性名（如 constructor）回 404，不回 200 空資料', async () => {
  storage.saveAndReadOfficialWeather({ '臺中市': weather() }, 'F-D0047-091', null);
  const response = await route({ fetchCWAWeekForecast: async () => [{ LocationName: '臺中市', WeatherElement: [] }], fetchCWASunriseSunset: async () => ({}) })({
    nextUrl: new URL('http://localhost/api/weather?county=constructor'), headers: new Headers(),
  });
  assert.equal(response.status, 404);
});

test('併發請求共用同一次官方同步與寫入，不重複呼叫 CWA', async () => {
  let calls = 0;
  const handler = route({
    fetchCWAWeekForecast: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 20)); return [{ LocationName: '臺中市', WeatherElement: [] }]; },
    fetchCWASunriseSunset: async () => ({}),
  });
  const responses = await Promise.all(Array.from({ length: 5 }, () => handler(request)));
  assert.deepEqual(responses.map(response => response.status), [200, 200, 200, 200, 200]);
  assert.equal(calls, 1);
});

test('同一 IP 超過每分鐘上限回 429，不回傳舊資料', async () => {
  const handler = route({ fetchCWAWeekForecast: fail, fetchCWA36hForecast: fail, fetchCWASunriseSunset: fail });
  const headers = new Headers({ 'x-real-ip': '203.0.113.9' });
  const statuses = [];
  for (let i = 0; i < 61; i++) statuses.push((await handler({ nextUrl: new URL('http://localhost/api/weather'), headers })).status);
  assert.equal(statuses.slice(0, 60).every(status => status === 503), true);
  assert.equal(statuses[60], 429);
});

