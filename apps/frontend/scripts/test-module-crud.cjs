const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function load(text,requireFn=require){const exports={};vm.runInNewContext(ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:requireFn,console,alert:()=>{}});return exports;}
const policy=load(read('src/shared/utils/moduleCrud.ts'));
const label='Laxmi Gallery',role=action=>policy.getModuleCrudRoleName(label,action),plain=value=>JSON.parse(JSON.stringify(value));
const legacy={email:'fixture@example.invalid',roles:['Merchant','Menu: Laxmi Gallery -> Products','Other module role']};
assert.deepEqual(plain(policy.resolveModuleCrudAccess(legacy,label)),{canRead:true,canWrite:true,canEdit:true,canDelete:false});
assert.deepEqual(plain(policy.resolveModuleCrudAccess(null,label)),{canRead:false,canWrite:false,canEdit:false,canDelete:false});
const matrix=[['Read',true,false,false],['Write',true,true,false],['Edit',true,false,true],['Configured',false,false,false],['Delete',false,false,false]];
for(const [action,canRead,canWrite,canEdit] of matrix)assert.deepEqual(plain(policy.resolveModuleCrudAccess({...legacy,roles:[role(action)]},label)),{canRead,canWrite,canEdit,canDelete:false});
assert.equal(policy.resolveModuleCrudAccess({...legacy,roles:['CRUD: Product Catalogue 2.0 -> Read']},label).canWrite,false);
assert.equal(policy.resolveModuleCrudAccess({...legacy,roles:['CRUD: Task Center -> Read']},label).canWrite,true);
for(const roleName of ['System Admin','System Administrator','Super Admin'])assert.equal(policy.resolveModuleCrudAccess({roles:[roleName,role('Configured')]},label).canDelete,true);
assert.equal(policy.resolveModuleCrudAccess({email:'admin@liinexus.com',roles:[role('Configured')]},label).canWrite,true);
const custom=policy.setModuleCrudCustom(legacy.roles,label,true);
assert.equal(policy.resolveModuleCrudAccess({...legacy,roles:custom},label).canEdit,true);
const denied=policy.toggleModuleCrudAction(custom,label,'Read',true);
assert.equal(policy.isModuleCrudConfigured(denied,label),true);assert.equal(policy.resolveModuleCrudAccess({...legacy,roles:denied},label).canRead,false);
assert.deepEqual(plain(policy.setModuleCrudCustom(custom,label,false)),legacy.roles);
assert.deepEqual(legacy.roles,['Merchant','Menu: Laxmi Gallery -> Products','Other module role']);

// Render and exercise the real Permissions component with isolated React state and API stubs.
const user={id:'fixture-user',fullName:'Fixture user',...legacy};
const initialRoles=user.roles.map((name,i)=>({id:'role-'+i,name}));
const baseline={[label]:{canRead:true,canWrite:false,canEdit:false,canDelete:false},HR:{canRead:false,canWrite:false,canEdit:false,canDelete:false}};
const states=[initialRoles,[user],user.id,[...user.roles],false,{[user.id]:baseline},true,""];let cursor=0;const calls=[];
const React={useState:init=>{const index=cursor++;if(!(index in states))states[index]=init;return [states[index],update=>{states[index]=typeof update==='function'?update(states[index]):update}]},useEffect:()=>{}};
const api={rolesApi:{list:async()=>{calls.push('unexpected read');return []},create:async(name)=>{calls.push(['create',name]);return{id:name,name}},assignToUser:async(id,roleId)=>calls.push(['assign',id,roleId]),removeFromUser:async(id,roleId)=>calls.push(['remove',id,roleId])}};
const menuSource=read('src/shared/components/AdminLayout.tsx');
const menuAst=ts.createSourceFile('AdminLayout.tsx',menuSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let sectionLiteral;function findSections(n){if(ts.isVariableDeclaration(n)&&n.name.getText(menuAst)==='SECTIONS')sectionLiteral=n.initializer.getText(menuAst);ts.forEachChild(n,findSections)}findSections(menuAst);
const sections=vm.runInNewContext('('+sectionLiteral+')');
const component=load(read('src/modules/admin/permissions/pages/PermissionsPage.tsx'),name=>{
 if(name.includes('axiosInstance'))return {axiosInstance:{get:async()=>({data:{data:{[user.id]:baseline}}})}};
 if(name==='react')return React;
 if(name==='react/jsx-runtime')return require(name);
 if(name.includes('moduleCrud'))return policy;
 if(name.includes('usePermissions'))return policy;
 if(name.includes('rolesApi'))return api;
 if(name.includes('usersApi'))return {usersApi:{list:async()=>{throw Error('No actual API reads in render fixture')}}};
 if(name.includes('AdminLayout'))return {SECTIONS:sections};
 throw Error('Unexpected import '+name);
}).default;
function elements(){cursor=0;const result=[];function visit(element){if(Array.isArray(element))return element.forEach(visit);if(!element||typeof element!=='object')return;result.push(element);visit(element.props?.children)}visit(component());return result;}
function input(name){return elements().find(el=>el.type==='input'&&el.props['aria-label']===name).props}
function save(){return elements().find(el=>el.type==='button'&&el.props.children==='Save Permissions').props.onClick()}
(async()=>{
 assert.equal(sections.length,22);
 assert.equal(elements().some(el=>String(el.props?.['aria-label']||'').startsWith('Custom actions')),false);
 for(const section of sections)for(const action of policy.CRUD_ACTIONS)assert.equal(input(action+' access for '+section.label).disabled,action==='Delete');
 assert.equal(input('Read access for '+label).checked,true);
 assert.equal(input('Write access for '+label).checked,false);
 assert.equal(input('Read access for HR').checked,false);
 assert.equal(calls.length,0);
 await save();assert.equal(calls.length,0,'Unchanged Save must not assign default roles');
 input('Write access for '+label).onChange();
 assert.equal(input('Write access for '+label).checked,true);
 assert.equal(input('Edit access for '+label).checked,false);
 assert.equal(calls.length,0,'Checkbox changes remain staged');
 input('Read access for '+label).onChange();
 assert.equal(input('Write access for '+label).checked,false);
 assert.equal(input('Edit access for '+label).checked,false);
 await save();
 assert.equal(calls.filter(call=>Array.isArray(call)&&call[0]==='assign').length,1);
 assert.equal(calls.filter(call=>Array.isArray(call)&&call[0]==='remove').length,0);
 assert.ok(states[1][0].roles.includes('Merchant'));assert.ok(states[1][0].roles.includes('Other module role'));
 assert.ok(states[1][0].roles.includes(role('Configured')));
 states[6]=false;
 assert.equal(input('Read access for '+label).disabled,true);
 const count=calls.length;await save();assert.equal(calls.length,count);
 console.log('PASS: all 22 modules have direct controls without Custom access; existing saved access is shown; unchanged Save assigns nothing; first edit preserves unselected rights; deny-all, unrelated roles and loading failure safety. Mock APIs only.');
})().catch(error=>{console.error(error);process.exitCode=1});
