import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadTS } from './load-ts.mjs';
const storage = loadTS('../lib/db.ts');
let testDirectory, previousDatabasePath;
beforeEach(() => {
  previousDatabasePath = process.env.WEATHER_DB_PATH;
  testDirectory = mkdtempSync(join(tmpdir(), 'weather-tests-'));
  process.env.WEATHER_DB_PATH = join(testDirectory, 'test.db');
});
afterEach(() => {
  if (previousDatabasePath === undefined) delete process.env.WEATHER_DB_PATH;
  else process.env.WEATHER_DB_PATH = previousDatabasePath;
  rmSync(testDirectory, { recursive: true, force: true });
});
const { normalizeCWAWeekLocation, normalizeCWALocation, numberOrNull } = loadTS('../lib/cwa/normalize.ts');
const { formatRain, formatTemperature, escapeHTML } = loadTS('../lib/weather-display.ts');
test('地圖標記插入的文字會跳脫 HTML 特殊字元', () => {
  assert.equal(escapeHTML('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});
const now = new Date('2026-10-05T09:00:00+08:00');
const starts = ['2026-10-05T06:00:00+08:00', '2026-10-05T18:00:00+08:00', '2026-10-06T06:00:00+08:00'];
const ends = ['2026-10-05T18:00:00+08:00', '2026-10-06T06:00:00+08:00', '2026-10-06T18:00:00+08:00'];
// 以下合成資料僅供測試缺值情境，網站與 API 不載入此檔。
const element = (name, field, values) => ({ ElementName: name, Time: values.map((value,i) => ({ StartTime: starts[i], EndTime: ends[i], ElementValue: [{ [field]: value }] })) });
function fixture() { return { LocationName: '臺中市', WeatherElement: [
  element('最高溫度','MaxTemperature',['33','29','31']), element('最低溫度','MinTemperature',['26','24','24']),
  element('平均溫度','Temperature',['30','26','28']), element('天氣現象','Weather',['晴時多雲','多雲','陰天']),
  element('最大舒適度指數','MaxComfortIndexDescription',['悶熱','舒適','舒適']),
  element('最小舒適度指數','MinComfortIndexDescription',['舒適','舒適','舒適']),
  element('12小時降雨機率','ProbabilityOfPrecipitation',['0','-','-']),
  element('最高體感溫度','MaxApparentTemperature',['34','28','32']), element('最低體感溫度','MinApparentTemperature',['28','25','25']),
] }; }

test('保留官方舒適度範圍、真實 0% 與未提供的機率', () => {
  const data = normalizeCWAWeekLocation(fixture(), undefined, now);
  assert.equal(data.periods[0].comfort,'舒適至悶熱');
  assert.equal(data.periods[1].comfort,'舒適');
  assert.equal(data.periods[0].rainProb,0);
  assert.equal(data.periods[1].rainProb,null);
  assert.equal(data.weekly[0].dayRainProb,0);
  assert.equal(data.weekly[0].nightRainProb,null);
  assert.equal(data.weekly[0].rainProb,null);
  assert.equal(formatRain(null),'-');
  assert.equal(formatRain(0),'0%');
});
test('官方沒有的欄位保持缺值，不製造 AQI、UV、體感平均或日出日沒', () => {
  const data = normalizeCWAWeekLocation(fixture(), undefined, now);
  for(const field of ['aqi','uvIndex','apparentTemp','sunrise','sunset']) assert.equal(data.current[field],null);
  assert.equal(data.current.minApparentTemp,28);
  assert.equal(data.current.maxApparentTemp,34);
  assert.equal(formatTemperature(null,'C'),'-');
  for (const value of ['', '-', undefined, 'abc']) assert.equal(numberOrNull(value),null);
});
test('以時段對齊欄位，缺中間一筆也不挪用下一時段', () => {
  const raw = fixture();
  raw.WeatherElement.find(e=>e.ElementName==='最低溫度').Time.splice(1,1);
  const data = normalizeCWAWeekLocation(raw, undefined, now);
  assert.equal(data.periods[1].minTemp,null);
  assert.equal(data.periods[2].minTemp,24);
});
test('排除已結束的時段，白天與夜晚日期依臺灣時間', () => {
  const data = normalizeCWAWeekLocation(fixture(), undefined, new Date('2026-10-05T19:00:00+08:00'));
  assert.equal(data.periods[0].startTime,starts[1]);
  assert.equal(data.weekly[0].date,'10/5');
  assert.equal(data.weekly[0].dayOfWeek,'今天');
  assert.equal(data.weekly[0].maxTemp,null);
  assert.equal(data.periods[1].periodName,'明日白天');
});
test('36 小時備援不捏造七天預報或觀測溫度', () => {
  const data = normalizeCWALocation({locationName:'臺中市', weatherElement:[{elementName:'Wx',time:[{startTime:starts[0],endTime:ends[0],parameter:{parameterName:'晴'}}]}]},now);
  assert.deepEqual(data.weekly,[]);
  assert.equal(data.current.temp,null);
  assert.equal(data.periods[0].minTemp,null);
  assert.equal(data.periods[0].rainProb,null);
});
test('日出日沒只取臺灣當天，不挪用別日或固定時間', async () => {
  const client=loadTS('../lib/cwa/client.ts');
  const oldFetch=global.fetch, oldKey=process.env.CWA_API_KEY;
  process.env.CWA_API_KEY='test-key';
  global.fetch=async input => {
    assert.equal(new URL(input).searchParams.get('Date'),'2026-10-05');
    return {ok:true,json:async()=>({success:'true',records:{locations:{location:[{CountyName:'臺中市',time:[{Date:'2026-10-04',SunRiseTime:'05:50'},{Date:'2026-10-05',SunRiseTime:'05:51',SunSetTime:'17:41'}]},{CountyName:'臺北市',time:[{Date:'2026-10-04',SunRiseTime:'05:50'}]}]}}})};
  };
  try {assert.deepEqual(await client.fetchCWASunriseSunset(now),{'臺中市':{sunrise:'05:51',sunset:'17:41'}});}
  finally {global.fetch=oldFetch;if(oldKey===undefined)delete process.env.CWA_API_KEY;else process.env.CWA_API_KEY=oldKey;}
});
test('36 小時無時區時間在 UTC 伺服器仍以臺灣時間呈現', () => {
  const data=normalizeCWALocation({locationName:'臺中市',weatherElement:[{elementName:'Wx',time:[{startTime:'2026-10-05 06:00:00',endTime:'2026-10-05 18:00:00',parameter:{parameterName:'晴'}}]}]},now);
  assert.equal(data.periods[0].timeRangeDisplay,'06:00 - 18:00');
  assert.equal(data.periods[0].startTime,'2026-10-05T06:00:00+08:00');
  assert.equal(normalizeCWALocation({locationName:'臺中市',weatherElement:[{elementName:'Wx',time:[{startTime:'2026-10-05 06:00:00',endTime:'2026-10-05 18:00:00',parameter:{parameterName:'晴'}}]}]},new Date('2026-10-05T19:00:00+08:00')).periods.length,0);
});
function route(client) {
  return loadTS('../app/api/weather/route.ts',{
    '@/lib/cwa/client':client,
    '@/lib/cwa/normalize':{normalizeCWALocation,normalizeCWAWeekLocation},
    '@/lib/db':storage,
  }).GET;
}
const request=county=>({nextUrl:new URL(`http://localhost/api/weather${county?'?county='+encodeURIComponent(county):''}`),headers:new Headers()});
test('API 上游皆失敗時回傳 503，不回傳模擬或過期天氣',async()=>{
  const fail=async()=>{throw new Error('upstream unavailable');};
  const response=await route({fetchCWAWeekForecast:fail,fetchCWA36hForecast:fail,fetchCWASunriseSunset:fail})(request());
  assert.equal(response.status,503);
  assert.equal((await response.json()).data,undefined);
});
test('API 單一縣市保持回應形狀，支援台／臺且無效縣市回傳 404',async()=>{
  const get=route({fetchCWAWeekForecast:async()=>[fixture()],fetchCWASunriseSunset:async()=>({})});
  const result=await get(request('台中市'));
  assert.equal(result.status,200);
  assert.equal((await result.json()).data.county,'臺中市');
  assert.equal((await get(request('不存在'))).status,404);
});
test('API 一週資料失敗時只提供 36 小時與明確警示',async()=>{
  const get=route({fetchCWAWeekForecast:async()=>{throw new Error('offline');},fetchCWA36hForecast:async()=>[{locationName:'臺中市',weatherElement:[]}],fetchCWASunriseSunset:async()=>({})});
  const response=await get(request());
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.warnings.length,1);
  assert.deepEqual(body.data['臺中市'].weekly,[]);
  assert.equal(body.data['臺中市'].current.temp,null);
});
test('實際畫面將缺值顯示為半形 -，且不宣稱為即時觀測或良好空品', async()=>{
  const React=await import('react');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const display=loadTS('../lib/weather-display.ts');
  const Today=loadTS('../components/TodayWeather.tsx',{'@/lib/weather-display':display}).default;
  const Weekly=loadTS('../components/WeeklyForecast.tsx',{'@/lib/weather-display':display}).default;
  const data=normalizeCWAWeekLocation(fixture(),undefined,now);
  const today=renderToStaticMarkup(React.createElement(Today,{weather:data,unit:'C',onFocusMap(){}}));
  const week=renderToStaticMarkup(React.createElement(Weekly,{weather:data,unit:'C'}));
  assert.match(today,/非即時觀測/);
  assert.match(today,/尚未串接空品資料/);
  assert.doesNotMatch(today,/AQI 35|CWA 即時觀測更新|05:46/);
  assert.match(week,/日 0%／夜 -/);
  assert.doesNotMatch(week,/無劇烈颱風警報|觀星指數/);
});

test('空白、非有限數值與缺少欄位顯示 -，真實零值仍保留', () => {
  const {formatNumber, formatText, uvLevel, weatherIcon} = loadTS('../lib/weather-display.ts');
  for (const value of [null, undefined, NaN, Infinity]) {
    assert.equal(formatRain(value), '-');
    assert.equal(formatTemperature(value, 'F'), '-');
    assert.equal(formatNumber(value), '-');
    assert.equal(uvLevel(value), '-');
  }
  for (const value of [null, undefined, '', '  ', '-', '－']) assert.equal(formatText(value), '-');
  assert.equal(formatTemperature(0, 'C'), '0°');
  assert.equal(formatNumber(0), '0');
  for (const value of ['', '-', '資料暫缺', '霧']) assert.equal(weatherIcon(value), '-');
});

test('官方未提供文字與舒適度時，不產生天氣描述或生活建議', () => {
  const raw = fixture();
  raw.WeatherElement.find(e => e.ElementName === '天氣現象').Time = [];
  raw.WeatherElement.find(e => e.ElementName === '最小舒適度指數').Time[0].ElementValue[0].MinComfortIndexDescription = '-';
  const data = normalizeCWAWeekLocation(raw, undefined, now);
  assert.equal(data.current.weather, '-');
  assert.equal(data.current.comfort, '-');
  assert.equal(data.current.advice, '-');
  assert.equal(data.weekly[0].weather, '-');
});

test('缺白天最高溫時，畫面不能借用夜間最高溫', async () => {
  const React = await import('react');
  const {renderToStaticMarkup} = await import('react-dom/server');
  const display = loadTS('../lib/weather-display.ts');
  const Today = loadTS('../components/TodayWeather.tsx', {'@/lib/weather-display': display}).default;
  const data = normalizeCWAWeekLocation(fixture(), undefined, new Date('2026-10-05T19:00:00+08:00'));
  assert.equal(data.periods[0].maxTemp, 29);
  const html = renderToStaticMarkup(React.createElement(Today, {weather: data, unit: 'C', onFocusMap(){}}));
  assert.match(html, /白天最高 - \/ 夜間最低 24°/);
  assert.doesNotMatch(html, /白天最高 29°/);
});

test('整筆資料、整週數值缺少時顯示 -，不產生天氣圖示或溫度曲線', async () => {
  const React = await import('react');
  const {renderToStaticMarkup} = await import('react-dom/server');
  const display = loadTS('../lib/weather-display.ts');
  const Today = loadTS('../components/TodayWeather.tsx', {'@/lib/weather-display': display}).default;
  const Weekly = loadTS('../components/WeeklyForecast.tsx', {'@/lib/weather-display': display}).default;
  for (const Component of [Today, Weekly]) {
    const empty = renderToStaticMarkup(React.createElement(Component, {weather: null, unit: 'C'}));
    assert.match(empty, />-<\/div>/);
  }
  const raw = fixture();
  for (const entry of raw.WeatherElement) {
    for (const time of entry.Time) {
      for (const key of Object.keys(time.ElementValue[0])) time.ElementValue[0][key] = '-';
    }
  }
  const data = normalizeCWAWeekLocation(raw, undefined, now);
  const html = renderToStaticMarkup(React.createElement(Weekly, {weather: data, unit: 'C'}));
  assert.match(html, /日 -／夜 -/);
  assert.doesNotMatch(html, /<svg|<circle|partly_cloudy_day|>cloud<|>wb_sunny<|NaN|Infinity|undefined/);
});
