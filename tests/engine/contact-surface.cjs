/* Superficie de la geometría renderizable, no caja de envoltura. */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const K=require("../../studio-engine/kinematics.js");
(async()=>{
 const src=fs.readFileSync(path.resolve(__dirname,"../../three-r160.module.js"));
 const T=await import("data:text/javascript;base64,"+src.toString("base64"));
 const root=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(2,2,2));
 root.position.set(3,0,0);root.scale.set(2,1,.5);root.add(mesh);
 const r=K.surfaceContact({root,point:{x:6,y:0,z:0},THREE:T});
 assert.ok(Math.abs(r.distance-1)<1e-8,JSON.stringify(r));
 assert.ok(Math.abs(r.point.x-5)<1e-8,JSON.stringify(r));
 assert.equal(r.triangles,12);
 assert.equal(K.surfaceContact({root,point:{x:6,y:0,z:0},THREE:T,maxTriangles:2}).error,"limite_triangulos");
 const sphere=new T.Mesh(new T.SphereGeometry(1,12,10));
 const center=K.surfaceContact({root:sphere,point:{x:0,y:0,z:0},THREE:T});
 assert.ok(center.distance>.8&&center.distance<=1,"el centro no está sobre la superficie de la esfera: "+JSON.stringify(center));
 mesh.visible=false;
 assert.equal(K.surfaceContact({root,point:{x:0,y:0,z:0},THREE:T}).error,"sin_superficie");
 assert.equal(K.surfaceContact({root,point:{x:NaN,y:0,z:0},THREE:T}).error,"entrada_invalida");
 console.log("Contacto: distancia a triángulos en coordenadas mundo y límite verificados");
})().catch(err=>{console.error(err);process.exitCode=1});
