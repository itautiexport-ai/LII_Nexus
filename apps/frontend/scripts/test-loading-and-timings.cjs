const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function compile(file,extra={}){
 const source=fs.readFileSync(path.join(__dirname,'../src',file),'utf8').replace(/import\.meta\.env\.DEV/g,'true').replace(/import\.meta\.env\.VITE_LOCAL_PERFORMANCE/g,'"true"');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:name=>{
  if(name.startsWith('.')){const base=path.resolve(path.join(__dirname,'../src',path.dirname(file)),name);return compile(path.relative(path.join(__dirname,'../src'),fs.existsSync(base+'.tsx')?base+'.tsx':base+'.ts'),extra);}
  return require(name);
 },performance,location:{hostname:'127.0.0.1'},...extra});return exports;
}
const {LoadStatus}=compile('shared/components/LoadStatus.tsx');
assert.match(renderToStaticMarkup(React.createElement(LoadStatus,{loading:true,label:'Loading orders…'})),/role="status"/);
assert.doesNotMatch(renderToStaticMarkup(React.createElement(LoadStatus,{loading:true,error:'failed'})),/role="alert"/);
assert.match(renderToStaticMarkup(React.createElement(LoadStatus,{loading:false,error:'failed',retry:()=>{}})),/Retry/);
assert.equal(renderToStaticMarkup(React.createElement(LoadStatus,{loading:false})), '');
const {RouteErrorBoundary}=compile('shared/components/RouteErrorBoundary.tsx');
const boundary=new RouteErrorBoundary({children:'content'});boundary.state={failed:true};
assert.match(renderToStaticMarkup(boundary.render()),/Retry page/);
const activity=compile('shared/performance/requestActivity.ts');let events=0;const unsub=activity.subscribeActivity(()=>events++);
const first=activity.beginRequest('/users?search=PRIVATE_NAME');const second=activity.beginRequest('/catalogue/products/PRIVATE_ID?token=SECRET');
assert.equal(activity.getPendingRequests(),2);activity.finishRequest(first,200);assert.equal(activity.getPendingRequests(),1);
activity.finishRequest(second,0,true);activity.finishRequest(second,0,true);assert.equal(activity.getPendingRequests(),0);
activity.finishRequest(activity.beginRequest('/private-route/SECRET'),503);
const samples=activity.performanceSnapshot().requests;assert.equal(samples.length,3);assert.equal(samples[1].outcome,'cancelled');assert.equal(samples[2].outcome,'error');
assert.doesNotMatch(JSON.stringify(samples),/PRIVATE|SECRET|search|token/);
for(let i=0;i<210;i++)activity.finishRequest(activity.beginRequest('/users'),200);
assert.equal(activity.performanceSnapshot().requests.length,200);unsub();assert.ok(events>0);
const publicHost=compile('shared/performance/requestActivity.ts',{location:{hostname:'example.invalid'}});
assert.equal(publicHost.diagnosticsEnabled,false);
publicHost.finishRequest(publicHost.beginRequest('/users?search=PRIVATE'),200);
assert.equal(publicHost.performanceSnapshot().requests.length,0);
assert.match(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),/Loading application/);
console.log('PASS: loading/error/settled states, route fallback, concurrent requests, cancellation/error cleanup, bounded timings and no private query/ID retention.');
