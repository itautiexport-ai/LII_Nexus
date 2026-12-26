const fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/modules/fms/application/services/FmsExecutionService.ts','utf8');
const ast=ts.createSourceFile('FmsExecutionService.ts',source,ts.ScriptTarget.Latest,true);const checks=[];
function walk(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='hasAdminRole'&&node.initializer?.getText(ast).startsWith('userRows.some'))checks.push(node.initializer.getText(ast));ts.forEachChild(node,walk)}walk(ast);
assert.equal(checks.length,3);
for(const expression of checks){
 const code=ts.transpileModule('const result = '+expression+'; result;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const run=(role_name,designation_title='',email='fixture@example.invalid')=>vm.runInNewContext(code,{userRows:[{role_name,designation_title,email}]});
 for(const role of ['CRUD: Administration -> Read','CRUD: Order Management -> Edit','CRUD: DPR Management -> Write','CRUD: Task Center -> Configured'])assert.equal(run(role),false,role);
 if(!expression.includes('storedRoleName')) { for(const role of ['System Admin','Super Admin','Admin','CEO','HOD','Director'])assert.equal(run(role),true);assert.equal(run('Employee'),false);continue; }
 for(const role of ['Admin','Management','CEO','HOD','Director','Menu: Administration'])assert.equal(run(role),true,'Preserve pre-existing role behavior: '+role);
 assert.equal(run('Employee'),false);assert.equal(run('CRUD: Administration -> Read','Admin'),true);assert.equal(run('Employee','','admin@liinexus.com'),true);
}
console.log('PASS: all three real FMS authority checks ignore CRUD flags as organizational roles; existing email/designation/role authority and non-admin denial remain intact. No DB queries.');
