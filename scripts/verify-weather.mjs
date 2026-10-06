// 比對實際 API 與氣象署官網表格。只有全部一致才以 exit 0 結束。
import 'dotenv/config';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { writeFile } from 'node:fs/promises';

const base = process.argv[2] || 'http://localhost:3000';
const ids = {'基隆市':'10017','臺北市':'63','新北市':'65','桃園市':'68','新竹市':'10018','新竹縣':'10004','苗栗縣':'10005','臺中市':'66','彰化縣':'10007','南投縣':'10008','雲林縣':'10009','嘉義市':'10020','嘉義縣':'10010','臺南市':'67','高雄市':'64','屏東縣':'10013','宜蘭縣':'10002','花蓮縣':'10015','臺東縣':'10014','澎湖縣':'10016','金門縣':'09020','連江縣':'09007'};
const sources = {
  weekly: 'https://www.cwa.gov.tw/Data/js/week/ChartData_Week_County_C.js',
  periods: 'https://www.cwa.gov.tw/Data/js/TableData_36hr_County_C.js',
  weekAPI: 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-D0047-091',
  sunAPI: 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/A-B0062-001',
};
const key=process.env.CWA_API_KEY || process.env.CWAKey;
assert.ok(key,'請設定 CWA_API_KEY 或 CWAKey');
const today = new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
const withKey=(url,params={})=>`${url}?${new URLSearchParams({Authorization:key,...params})}`;
async function read(url,json=true) {
  const r=await fetch(url,{signal:AbortSignal.timeout(60000),cache:'no-store'});
  assert.equal(r.status,200,`HTTP ${r.status}: ${new URL(url).pathname}`);
  return json ? r.json() : r.text();
}
const cacheTime = new Date().toLocaleString('sv-SE', {timeZone:'Asia/Taipei'}).replace(/[- :]/g,'');
const [actual,weekJS,shortJS,rawWeek,rawSun]=await Promise.all([
  read(`${base}/api/weather`),read(`${sources.weekly}?T=${cacheTime}`,false),read(`${sources.periods}?T=${cacheTime}`,false),
  read(withKey(sources.weekAPI)),read(withKey(sources.sunAPI,{Date:today})),
]);
assert.equal(actual.source,'cwa-live');
assert.equal(actual.storage,'sqlite');
assert.equal(actual.total,22);
assert.deepEqual(actual.warnings,[]);
const context=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
vm.runInContext(weekJS,context,{timeout:1000});vm.runInContext(shortJS,context,{timeout:1000});
let checks=0;const differences=[];
function check(path,got,want) { checks++; if(got!==want)differences.push({path,actual:got,official:want}); }
const num=value=>value==null||value==='-'||value===''?null:Number(value);
for(const [county,id] of Object.entries(ids)) {
  const data=actual.data[county];assert.ok(data,`${county} 資料遺失`);
  const short=context.TableData_36hr[id],chart=context.TempArray_Week[id];
  check(`${county}.periods.length`,data.periods.length,3);
  for(let i=0;i<3;i++) {
    const p=data.periods[i],ref=short[i];
    for(const [field,expected] of Object.entries({maxTemp:num(ref.Temp.C.H),minTemp:num(ref.Temp.C.L),rainProb:num(ref.PoP),weather:ref.Wx,comfort:ref.CI})) check(`${county}.periods[${i}].${field}`,p[field],expected);
    const officialRange=ref.TimeRange;
    const label=time=>`${time.slice(5,10).replace("-","/")}-${time.slice(11,16)}`;
    check(`${county}.periods[${i}].time`,`${label(p.startTime)} ~ ${label(p.endTime)}`,officialRange);
  }
  const location=rawWeek.records.Locations[0].Location.find(l=>l.LocationName===county);
  const element=name=>location.WeatherElement.find(e=>e.ElementName===name)?.Time??[];
  const at=(name,start)=>element(name).find(t=>Date.parse(t.StartTime)<=Date.parse(start)&&Date.parse(start)<Date.parse(t.EndTime))?.ElementValue[0];
  check(`${county}.weekly.length`,data.weekly.length,7);
  for(let d=0;d<7;d++) {
    const day=data.weekly[d],index=d*2;
    const date=context.Time_Week[index].split('<br>')[0].split('/').map(Number).join('/');
    check(`${county}.weekly[${d}].date`,day.date,date);
    for(const [field,want] of Object.entries({maxTemp:chart.C.H[index],minTemp:chart.C.L[index+1],weather:chart.Wx[index][1]}))check(`${county}.weekly[${d}].${field}`,day[field],want);
    for(const [field,hour] of [['dayRainProb','06'],['nightRainProb','18']]) {
      // 發布時間可能是 12:00，不能固定用 06:00 查找當日白天。
      const rainTime=element('12小時降雨機率').find(t=>{
        const localDate=new Date(t.StartTime).toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'});
        const [,month,date]=localDate.split('-');
        const time=new Date(t.StartTime).toLocaleTimeString('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit'});
        return `${Number(month)}/${Number(date)}`===day.date && (hour==='18'?Number(time)>=18:Number(time)>=6&&Number(time)<18);
      });
      check(`${county}.weekly[${d}].${field}`,day[field],num(rainTime?.ElementValue[0]?.ProbabilityOfPrecipitation));
    }
  }
  const first=element('最高溫度').find(t=>Date.parse(t.EndTime)>Date.now());
  for(const [field,name,key] of [['temp','平均溫度','Temperature'],['minApparentTemp','最低體感溫度','MinApparentTemperature'],['maxApparentTemp','最高體感溫度','MaxApparentTemperature'],['uvIndex','紫外線指數','UVIndex']])check(`${county}.current.${field}`,data.current[field],num(at(name,first.StartTime)?.[key]));
  for(const field of ['weather','comfort','rainProb'])check(`${county}.current.${field}`,data.current[field],data.periods[0][field]);
  check(`${county}.current.aqi`,data.current.aqi,null);
  const sun=rawSun.records.locations.location.find(l=>l.CountyName===county)?.time.find(t=>t.Date===today);
  check(`${county}.sunrise`,data.current.sunrise,sun?.SunRiseTime??null);
  check(`${county}.sunset`,data.current.sunset,sun?.SunSetTime??null);
}
const report={verifiedAt:new Date().toISOString(),target:base,storage:actual.storage,counties:22,checks,differences,officialTableUpdated:shortJS.match(/Updated: ([^\n]+)/)?.[1],officialChartUpdated:weekJS.match(/Updated: ([^\n]+)/)?.[1],sources};
await writeFile(process.env.WEATHER_REPORT_PATH||'/tmp/weather-sync-verification.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report, differences: differences.slice(0,5), differenceCount:differences.length},null,2));
assert.equal(differences.length,0,'資料與官方不一致；請檢查報告或官方發布時間差');
