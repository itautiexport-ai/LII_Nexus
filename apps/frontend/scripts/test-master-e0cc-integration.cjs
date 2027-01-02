const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process'),ts=require('typescript');
const path=require('node:path'),root=path.resolve(__dirname,'..');
const layoutPath='apps/frontend/src/shared/components/AdminLayout.tsx';
const current=fs.readFileSync(path.join(root,'src/shared/components/AdminLayout.tsx'),'utf8');
const previous=cp.execFileSync('git',['show','23e41b08:'+layoutPath],{cwd:root,encoding:'utf8'});
function sections(source){const ast=ts.createSourceFile('layout.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let expression;function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='SECTIONS')expression=node.initializer.getText(ast);ts.forEachChild(node,visit);}visit(ast);return JSON.parse(JSON.stringify(vm.runInNewContext('('+expression+')')));}
const before=sections(previous),after=sections(current);
function leaves(items){return items.flatMap(item=>[...(item.to?[item.label+'|'+item.to]:[]),...leaves(item.items||[])]);}
for(const old of before){const next=after.find(section=>section.key===old.key);assert.ok(next,old.key);assert.equal(next.label,old.label);assert.deepEqual(next.allowedRoles,old.allowedRoles);const kept=new Set(leaves(next.items));for(const leaf of leaves(old.items))assert.ok(kept.has(leaf),old.key+': '+leaf);}
assert.ok(after.some(section=>section.key==='procurement-inventory'));
assert.ok(after.some(section=>section.key==='business-partner-management'));
const router=fs.readFileSync(path.join(root,'src/app/router/AppRouter.tsx'),'utf8');
for(const name of ['PpicPage','PpicBomPage','PpicMaterialPlanningPage','PpicJobOrderPlanningPage','PpicJobOrderPage','ItemCreationPage','PurchaseIndentPage','PurchasePoCreationPage','InventoryStockListPage','MaterialIssuePage','ScanLabelPage','ProductTechnicalLibraryPage'])assert.match(router,new RegExp('const '+name+' = lazy'));
assert.doesNotMatch(router,/RouteAccessGuard|from .*routeAccess/);
assert.match(current,/path\.startsWith\("\/admin\/material-inward\/"\)\) return "Material Inward"/);
console.log('PASS: every existing menu label, default role and navigation path retained; new modules present; new pages lazy-loaded; Material Inward shortcuts retain original permission family. No DB/network activity.');
