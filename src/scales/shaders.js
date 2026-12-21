export const scaleVert = /* glsl */`
uniform sampler2D tPosA, tPosB, tColA, tColB;
uniform float uMix, uT, uPhase, uAmp, uMothA, uMothB, uPhoto, uBurst, uPtrOn;
uniform vec4 uFitA, uFitB;             // xyz offset, w scale
uniform vec2 uPtr; uniform vec3 uSway; // moth tilt
attribute vec2 aRef; attribute vec4 aRnd;
varying vec3 vN, vP, vC; varying float vY, vR;
const float PI = 3.14159265;
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
// a wing beat travels from the body to the wing tip
mat3 beat(vec3 p){
  float ax = abs(p.x), k = smoothstep(.1, .5, ax);
  float a = k * (.2 + uAmp * sin(uPhase - ax * .3 - smoothstep(.6, -1.6, p.y) * .45));
  return ry(-sign(p.x) * a);
}
void main(){
  vec4 pa = texture2D(tPosA, aRef), pb = texture2D(tPosB, aRef);
  vec4 ca = texture2D(tColA, aRef), cb = texture2D(tColB, aRef);
  mat3 tilt = rz(uSway.z) * ry(uSway.y) * rx(uSway.x);
  mat3 ra = uMothA > .5 ? tilt * beat(pa.xyz) : mat3(1.);
  mat3 rb = uMothB > .5 ? tilt * beat(pb.xyz) : mat3(1.);
  vec3 A = ra * pa.xyz * uFitA.w + uFitA.xyz, B = rb * pb.xyz * uFitB.w + uFitB.xyz;
  float delay = aRnd.x * .34 + clamp(.5 - A.y * .1, 0., 1.) * .2;
  float m = clamp(uMix * 1.54 - delay, 0., 1.); m = m * m * (3. - 2. * m);
  float air = sin(PI * m);
  vec3 p = mix(A, B, m);
  // flight: a slow spiral that opens and closes
  float th = air * (1.1 + aRnd.y * 1.5) * (aRnd.z > .5 ? 1. : .55);
  p.xz = mat2(cos(th), sin(th), -sin(th), cos(th)) * p.xz;
  p += air * vec3(sin(p.y * 1.1 + uT * .7 + aRnd.y * 6.3) * 1.3, cos(p.x * .9 + uT * .5 + aRnd.z * 6.3) * 1.1, (aRnd.w - .4) * 4.2);
  // a few scales are always falling
  float loose = step(.987, aRnd.w), fall = fract(uT * .045 + aRnd.x);
  p += loose * vec3(sin(uT * .8 + aRnd.y * 20.) * .7 * fall, -fall * 5., fall * 1.6);
  // press: they scatter away from the finger
  p += uBurst * normalize(vec3(p.xy - uPtr, .8)) * (1.2 + aRnd.y * 3.);
  // the pointer is a light: scales lift towards it
  float d = length(p.xy - uPtr);
  float lift = exp(-d * d * .9) * uPtrOn * (1. - air);
  float ripple = max(0., sin(p.x * 1.1 - p.y * .8 - uT * 1.1)) * .22;
  p.z += lift * .4;
  float s = mix(pa.w * uFitA.w, pb.w * uFitB.w, m) * (1. + air * .35);
  s *= mix(1., 0., smoothstep(aRnd.x * .7, aRnd.x * .7 + .3, uPhoto));
  s *= mix(1., sin(fall * PI), loose);
  float ang = mix(ca.a, cb.a, step(.5, m)) * 2. * PI;
  mat3 R = rz(ang) * rx(-(.18 + lift * .8 + ripple + uPhoto * .5));
  R = (m < .5 ? ra : rb) * R;
  float tum = air * (4. + aRnd.z * 7.) + loose * uT * 2. + uBurst * 5. * aRnd.z;
  R = rx(tum * (aRnd.x - .3)) * ry(tum * (aRnd.y - .2)) * R;
  vec3 v = position; v.xy *= vec2(1.56, 2.3);
  vN = normalize(mat3(modelViewMatrix) * (R * normalize(vec3(position.x * 1.1, (position.y - .5) * .7, 1.))));
  vP = p; vC = mix(ca.rgb, cb.rgb, smoothstep(.3, .7, m)); vY = position.y; vR = aRnd.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + R * (v * s), 1.);
}`;

export const scaleFrag = /* glsl */`
uniform vec2 uPtr; uniform float uPtrOn, uPhoto;
varying vec3 vN, vP, vC; varying float vY, vR;
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(vec3(-2.5, 4.5, 6.) - vP);
  vec3 L2 = vec3(uPtr, 2.2) - vP; float r2 = dot(L2, L2);
  float dif = max(dot(N, L), 0.), cur = max(dot(N, normalize(L2)), 0.) / (1. + r2 * .28) * uPtrOn;
  float ndv = clamp(N.z, 0., 1.);
  vec3 irid = .5 + .5 * cos(6.283 * (ndv * 1.3 + vR * .15 + vec3(0., .33, .62)));
  float sp = pow(max(dot(reflect(-L, N), vec3(0., 0., 1.)), 0.), 18.);
  vec3 c = vC * (.76 + .32 * dif + .5 * cur) * (.82 + .24 * vY);
  c += irid * (pow(1. - ndv, 2.2) * .22 + sp * .2 + cur * .1);
  gl_FragColor = vec4(mix(c, vec3(1.), uPhoto * .6), 1.); // over the photo the last scales glint
}`;

export const photoVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const photoFrag = /* glsl */`
uniform sampler2D map; uniform float uShow, uAspect, uFade; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
  vec4 c = texture2D(map, vUv);
  vec2 g = vec2(vUv.x * uAspect, vUv.y) * 62.; g.x += mod(floor(g.y), 2.) * .5; // resolves scale by scale
  float n = h(floor(g)) * .7 + (1. - vUv.y) * .3;
  float a = c.a * smoothstep(n * .8, n * .8 + .2, uShow);
  a *= mix(1., smoothstep(0., .05, vUv.y) * smoothstep(0., .07, min(vUv.x, 1. - vUv.x)), uFade); // only for photos cropped by their frame
  if (a < .01) discard;
  gl_FragColor = vec4(c.rgb, a);
}`;
