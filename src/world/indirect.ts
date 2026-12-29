import { probes, voxels } from './mesh';

// Z-stacked RGBA8 slabs. No extra texture units, passes or CPU updates
// as the blinds, dawn, lightning and independent room/desk circuits move.
export const bounceSlices = 3;
export const indirectLighting = `
vec3 lightingCoord(vec3 p){
 return (p*${voxels.density}.+vec3(${voxels.x / 2}.,2.,${voxels.z / 2}.))/vec3(${voxels.x}.,${voxels.y}.,${voxels.z}.);
}
vec3 bakedIndirect(vec3 coord3,vec3 n){
 // Clamp to texel centres so the 3D filter cannot mix neighbouring slabs.
 const float endCap=${.5 / probes.z};
 const float stepZ=1./${bounceSlices}.;
 coord3.z=clamp(coord3.z,endCap,1.-endCap)*stepZ;
 vec4 interior=textureLod(bounceField,coord3,0.);
 vec4 exterior=textureLod(bounceField,coord3+vec3(0.,0.,stepZ),0.);
 vec4 direction=textureLod(bounceField,coord3+vec3(0.,0.,2.*stepZ),0.)*(255./127.)-(128./127.);
 // Low-order cosine convolution. Keep all three axes for the distributed
 // room fittings and the vertical moment for the broad desk and sky returns.
 float practical=max(.16,1.+1.42*dot(n,direction.xyz));
 float task=max(.16,1.+1.42*n.y*(exterior.a*(255./127.)-(128./127.)));
 float sky=max(.16,1.+1.42*n.y*direction.a);
 vec3 outside=windowTint.rgb+vec3(.69,.814,1.)*(storm.x+.37*storm.y);
 interior*=interior;
 return interior.rgb*(1.64*roomLight*practical)+taskLight.rgb*(1.69*taskLight.a*interior.a*task)
       +exterior.rgb*exterior.rgb*outside*(1.82*sky*(1.-.86*slats));
}
`;
