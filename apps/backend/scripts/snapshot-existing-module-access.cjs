// Read-only local audit. This does not create roles or modify any database records.
const fs=require('node:fs'),crypto=require('node:crypto');
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {readLegacyInputs,deriveExistingAccess,collectAccessRoutes,MODULE_LABELS}=require('../dist/shared/permissions/legacyModuleAccess');
const destination=process.argv[2];
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
(async()=>{
 if(!['localhost','127.0.0.1','::1'].includes(env.db.host))throw Error('Only local database is permitted.');
 if(!destination)throw Error('Provide a private audit output path.');
 const before=await readLegacyInputs();
 const routes=collectAccessRoutes(require('../dist/api/v1/router').default);
 const access=Object.fromEntries(before.users.map(user=>[user.id,deriveExistingAccess(user,routes)]));
 const after=await readLegacyInputs();
 if(hash(before)!==hash(after))throw Error('Source access changed during audit; rerun before accepting this snapshot.');
 fs.writeFileSync(destination,JSON.stringify({version:1,sourceHash:hash(before),createdAt:new Date().toISOString(),userCount:before.users.length,modules:MODULE_LABELS,access,sourceRoles:before.roles,sourceBindings:before.bindings,sourceRolePermissions:before.rolePermissions},null,2),{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({users:before.users.length,modules:MODULE_LABELS.length,userModuleMappings:before.users.length*MODULE_LABELS.length,existingRolesUnchanged:true,existingAssignmentsUnchanged:true,databaseWrites:0,privateAuditSaved:true},null,2));
})().catch(e=>{console.error(e.code||e.message);process.exitCode=1}).finally(()=>pool.end());
