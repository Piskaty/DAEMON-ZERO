// Inputs are in metres. Diffuse sees the emitter centre. Gloss sees the
// closest point on the source to the reflection ray. No integration LUT.
export const areaLighting = `
vec3 spherePoint(vec3 d,vec3 r,float radius){
 vec3 gap=r*max(0.,dot(d,r))-d;
 return d+gap*min(.995,radius*inversesqrt(max(1.e-7,dot(gap,gap))));
}
vec3 tubePoint(vec3 d,vec3 r,float extent){
 // The two galley tubes run along world Z.
 float t=max(0.,dot(d.xy,r.xy)/max(.0001,dot(r.xy,r.xy)));
 d.z+=clamp(t*r.z-d.z,-extent,extent);
 return spherePoint(d,r,.018);
}
vec3 monitorPoint(vec3 d,vec3 r){
 vec2 dir=deskBasis*r.xz;
 vec2 local=deskBasis*d.xz;
 float t=max(0.,local.y/min(-.015,dir.y));
 local.x+=clamp(t*dir.x-local.x,-.3325,.3325);
 d.y+=clamp(t*r.y-d.y,-.216,.216);
 d.xz=transpose(deskBasis)*local;
 return d;
}
// The angular widths and Smith view term are shared by all emitters.
struct Finish {
 float nv, a, a2, coat, coatWidth;
 vec3 t;
 float smithV;
};
// For a unit direction the squared bitangent projection is the
// complement of its tangent and normal components. Neither the signed
// bitangent nor a second vector need to stay live across light calls.
float brushLength(float t2,float n2){
 return .3025*t2+3.305785*max(0.,1.-n2-t2);
}
Finish prepareFinish(vec3 n,vec3 v,vec3 tangent,float nv,float rough,float coat,float width){
 float a=rough*rough;
 Finish m=Finish(max(.025,nv),a,a*a,coat,width,vec3(0.),0.);
 if(IS_STEEL){
   vec3 axis=cross(n,tangent);
   if(dot(axis,axis)<1.e-6)axis=cross(n,vec3(0.,1.,0.));
   m.t=cross(normalize(axis),n);
   m.smithV=sqrt(m.a2*brushLength(square(dot(m.t,v)),square(dot(n,v)))+m.nv*m.nv);
 }
 return m;
}
float brushed(Finish m,vec3 h,vec3 l,float nh2,float nl){
 float t2=square(dot(m.t,h));
 float d=3.305785*t2+.3025*max(0.,1.-nh2-t2)+m.a2*nh2;
 float tl=brushLength(square(dot(m.t,l)),nl*nl);
 float g=nl*m.smithV+m.nv*sqrt(m.a2*tl+nl*nl);
 return .5*m.a2/(max(.0001,g)*max(1.e-6*m.a2,d*d));
}
float ggx(float nh2,float nl,float nv,float a,float a2){
 float d=1.+(a2-1.)*nh2;
 float g=2.*nl*nv*(1.-a)+a*(nl+nv);
 return .5*a2/(max(1.e-7,d*d)*max(.0001,g));
}
vec3 coating(Finish m,vec3 base,float cone,float f,float nh2,float nl){
 float film=m.coat*(.04+.96*f); // air to lacquer, IOR 1.5
 float gain=square(m.coatWidth/(m.coatWidth+cone));
 float lobe=ggx(nh2,nl,m.nv,m.coatWidth,square(m.coatWidth));
 return mix(base,vec3(min(24.,nl*lobe*gain)),film);
}
vec3 velvet(Finish m,vec3 diffuse,float nh2,float nl){
 float inv=1./max(.16,m.a);
 float sheen=(1.+.5*inv)*pow(max(.0001,1.-nh2),.5*inv);
 return sqrt(max(diffuse,vec3(0.)))*(.33*nl*sheen/max(.01,nl+m.nv-nl*m.nv));
}
vec3 areaBRDF(Finish m,vec3 center,vec3 point,vec3 n,vec3 v,vec3 diffuse,vec3 f0,float radius){
 float invLen=inversesqrt(max(.000001,dot(center,center)));
 vec3 base=diffuse*max(0.,dot(n,center)*invLen);
 vec3 l=point*inversesqrt(max(.0000001,dot(point,point)));
 float nl=dot(n,l);
 if(nl<=0.)return base;
 // dot(l,h) = |l+v|/2. Only a brushed finish needs the vector h.
 float h2=max(.00001,2.+2.*dot(v,l));
 float nh2=sat(square(max(0.,dot(n,v)+nl))/h2);
 float f=fifth(1.-.5*sqrt(h2));
 float cone=.5*radius*invLen;
 float norm=square(m.a/(m.a+cone));
 float lobe=IS_STEEL?brushed(m,(v+l)*inversesqrt(h2),l,nh2,nl):ggx(nh2,nl,m.nv,m.a,m.a2);
 vec3 colour=base+mix(f0,vec3(1.),f)*min(15.,nl*lobe*norm);
 if(m.coat>0.)return coating(m,colour,cone,f,nh2,nl);
 if(IS_CLOTH)return colour+velvet(m,diffuse,nh2,nl);
 return colour;
}
`;
