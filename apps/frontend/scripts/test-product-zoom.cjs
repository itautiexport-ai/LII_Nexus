const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'../src');
function load(file,mocks={},globals={}){const exports={};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;vm.runInNewContext(code,{exports,require:name=>mocks[name]||(name.endsWith('.css')?{}:require(name)),...globals});return exports;}
const {productZoomGeometry:geometry}=load('modules/sourcewiz/utils/productZoom.ts');
const box={left:100,top:100,width:600,height:400,naturalWidth:1200,naturalHeight:600};
assert.equal(geometry(box,400,120,1200,800),null,'Letterbox is not magnified');
for(const [x,y]of [[100,150],[400,300],[700,450]]){const g=geometry(box,x,y,1200,800);assert.equal(g.size,300);assert.equal(g.backgroundWidth,1500);assert.equal(g.backgroundHeight,750);assert.equal((x-100)*2.5+g.backgroundX,150);assert.equal((y-150)*2.5+g.backgroundY,150);assert.ok(g.left>=12&&g.left+g.size<=1188);}
const portrait=geometry({left:0,top:0,width:400,height:400,naturalWidth:200,naturalHeight:400},200,200,500,500);assert.equal(portrait.backgroundWidth,500);assert.equal(portrait.backgroundHeight,1000);
assert.equal(geometry({...box,naturalWidth:0},400,300,1200,800),null);
const skeleton=load('shared/components/LoadingSkeleton.tsx');
for(const route of ['/admin/sourcewiz/products','/admin/sourcewiz/manage-products','/admin/sourcewiz/create-catalogue','/admin/sourcewiz/catalogue-history','/admin/sourcewiz/edit-catalogue/123'])assert.equal(skeleton.isGalleryLoadingPath(route),true,route);
for(const route of ['/login','/admin/users','/admin/permissions','/admin/fms','/admin/sourcewiz/list-products','/admin/sourcewiz/product-details/add','/admin/hr/notices','/admin/sourcewiz/products/123'])assert.equal(skeleton.isGalleryLoadingPath(route),false,route);
const {LoadStatus}=load('shared/components/LoadStatus.tsx',{'./LoadingSkeleton':skeleton});assert.doesNotMatch(renderToStaticMarkup(React.createElement(LoadStatus,{loading:true})),/nexus-skeleton/);assert.match(renderToStaticMarkup(React.createElement(LoadStatus,{loading:true,skeleton:true})),/nexus-skeleton/);assert.match(renderToStaticMarkup(React.createElement(LoadStatus,{loading:false,error:'failed',retry(){}})),/role="alert"/);
// Exercise the real pointer handlers: no original URL/portal until mouse hover, and clean dismissal.
let state=null,frames=new Map(),next=0,cleanups=[];const react={useState:()=>[state,value=>state=value],useRef:()=>({current:null}),useEffect:fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup)}};
const fakeWindow={innerWidth:1200,innerHeight:800,matchMedia:()=>({matches:true}),addEventListener(){},removeEventListener(){}};
const component=load('modules/sourcewiz/components/ProductImageZoom.tsx',{'react':react,'react-dom':{createPortal:node=>node},'./CatalogueCardImage':{CatalogueCardImage:()=>null},'../utils/productZoom':{productZoomGeometry:geometry}},{window:fakeWindow,document:{body:{}},requestAnimationFrame:fn=>{frames.set(++next,fn);return next},cancelAnimationFrame:id=>frames.delete(id)}).ProductImageZoom;
const props={src:'/thumbnail.webp',zoomSrc:'/original.jpg',alt:'Existing product'};
let tree=component(props);assert.equal(tree.props.children[1],null);assert.equal(tree.props.children[0].props.src,'/thumbnail.webp');
// DOMRect properties are prototype getters in browsers: do not rely on spreading it.
const rect=Object.create(null);Object.defineProperties(rect,{left:{get:()=>100},top:{get:()=>100},width:{get:()=>600},height:{get:()=>400}});
const image={complete:true,naturalWidth:1200,naturalHeight:600,getBoundingClientRect:()=>rect,getAttribute:()=>'/thumbnail.webp'};
const pointer={pointerType:'touch',clientX:400,clientY:300,currentTarget:{querySelector:()=>image}};
tree.props.onPointerMove(pointer);assert.equal(frames.size,0);pointer.pointerType='mouse';tree.props.onPointerMove(pointer);assert.equal(frames.size,1);[...frames.values()].forEach(fn=>fn());frames.clear();assert.equal(state.url,'/original.jpg');assert.equal(state.previewUrl,'/thumbnail.webp');tree.props.onPointerLeave();assert.equal(state,null);cleanups.forEach(fn=>fn());
for(const page of ['SourcewizProductsPage','SourcewizManageProductsPage','SourcewizCreateCataloguePage']){const source=fs.readFileSync(path.join(root,'modules/sourcewiz/pages/'+page+'.tsx'),'utf8');assert.doesNotMatch(source,/ProductImageZoom/);assert.match(source,/<CatalogueCardImage shimmer/)};
assert.doesNotMatch(fs.readFileSync(path.join(root,'../index.html'),'utf8'),/boot-shimmer|boot-grid/);
console.log('PASS: gallery-only shimmer, normal loading/error elsewhere, square 2.5x cursor geometry, letterbox/portrait/edge bounds, lazy original URL, touch exclusion and pointer dismissal. No DB writes.');

const detail=fs.readFileSync(path.join(root,'modules/sourcewiz/pages/SourcewizProductDetailPage.tsx'),'utf8');assert.equal((detail.match(/<ProductImageZoom\b/g)||[]).length,1);assert.match(detail,/<ProductImageZoom[\s\S]*?src=\{activeImage\}/);
const dpr=fs.readFileSync(path.join(root,'modules/reports/pages/DetailedProductionReportPage.tsx'),'utf8');assert.doesNotMatch(dpr,/Delete Entire DPR|dprApi\.remove\(/);assert.match(dpr,/dprApi\.removeItem\(deleteModalItem\.dprEntryId, deleteModalItem\.itemId\)/);
