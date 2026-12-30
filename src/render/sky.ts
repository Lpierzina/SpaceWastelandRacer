import * as THREE from 'three';

const vert = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Procedural purple/pink nebula with a bright core and a starfield. Rendered once into a cubemap.
const frag = /* glsl */`
varying vec3 vDir;
uniform vec3 uCore;
float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sq(float x) { return x * x; } // (pow of a negative number isn't a number)
vec3 dirOf(vec3 v) { return v / max(length(v), 1e-6); } // (nor is the direction of nothing)
float n(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
float star(vec3 d, float res, float thresh) {
  vec3 c = floor(d * res); float r = h(c);
  if (r <= thresh) return 0.0;
  vec3 cp = (c + 0.5) / res; float dd = length(d - normalize(cp)) * res;
  // a few bright ones and many faint, small ones, as in a real sky (all much alike, they look like snow)
  float m = (r - thresh) / (1.0 - thresh);
  return smoothstep(0.3 + 0.36 * m * m, 0.0, dd) * (0.4 + 0.7 * m + 2.4 * m * m * m * m);
}
// Aurum Drift: near-black space, a band of gold dust with dark lanes, a warm distant star and a dense golden starfield.
#if THEME == 1
vec3 goldSky(vec3 d) {
  vec3 col = vec3(0.010, 0.008, 0.016);
  float band = exp(-sq(dot(d, normalize(vec3(-0.3, 1.0, 0.25)))) / 0.06);
  vec3 q = vec3(fbm(d * 3.0), fbm(d * 3.0 + 4.1), fbm(d * 3.0 + 8.3));
  float dust = fbm(d * 4.0 + q * 2.2);
  float dv = max(0.0, dust - 0.40) * 3.2 * (0.18 + band * 1.25);
  float lanes = smoothstep(0.5, 0.72, fbm(d * 7.0 + 21.0));
  dv *= 1.0 - 0.75 * lanes * band;
  col += mix(vec3(0.30, 0.16, 0.04), vec3(1.0, 0.78, 0.38), clamp(dv, 0.0, 1.0)) * dv * 0.55;
  col += vec3(1.0, 0.9, 0.7) * clamp(dv - 1.0, 0.0, 1.0) * 0.4;
  // faint blue-violet far nebulosity for depth
  col += vec3(0.05, 0.06, 0.14) * smoothstep(0.55, 0.8, fbm(d * 1.6 + 30.0)) * 0.8;
  float sd = max(0.0, dot(d, normalize(uCore)));
  col += vec3(1.0, 0.82, 0.5) * pow(sd, 400.0) * 3.0 + vec3(1.0, 0.65, 0.3) * pow(sd, 18.0) * 0.5 + vec3(0.9, 0.55, 0.2) * pow(sd, 3.0) * 0.06;
  // stars: bright sparse ones, plus fine gold dust stars that thicken inside the band
  col += vec3(1.0, 0.92, 0.75) * star(d, 300.0, 0.9955);
  col += vec3(1.0, 0.8, 0.45) * star(d, 700.0, 0.985 - band * 0.02) * 0.55;
  col += vec3(1.0, 0.85, 0.6) * star(d, 1400.0, 0.992 - band * 0.03) * 0.35;
  return col;
}
#endif
// Jadeheart: a giant green gas giant with storm bands, a great storm, rings and a glowing atmosphere,
// lit from the side by the distant sun, over a dark teal starfield.
uniform vec3 uPlanet;
const float PR = 0.45;               // sin of the planet's angular radius (~28 degrees): it fills the sky
#if THEME == 2
vec3 bandCol(float w, float k) {
  vec3 a = vec3(0.02, 0.11, 0.07), b = vec3(0.16, 0.48, 0.28), c = vec3(0.70, 0.93, 0.66), e = vec3(0.40, 0.44, 0.14);
  float t = 0.5 + 0.5 * sin(w);
  vec3 col = mix(a, b, smoothstep(0.0, 0.5, t));
  col = mix(col, c, smoothstep(0.62, 1.0, t) * (0.6 + 0.4 * k));
  return mix(col, e, smoothstep(0.55, 0.8, k) * 0.45);
}
vec3 gasSky(vec3 d) {
  vec3 col = vec3(0.004, 0.012, 0.012);
  col += vec3(0.02, 0.07, 0.06) * smoothstep(0.45, 0.85, fbm(d * 1.8 + 40.0));
  col += vec3(0.85, 0.95, 1.0) * star(d, 320.0, 0.996);
  col += vec3(0.7, 1.0, 0.85) * star(d, 800.0, 0.992) * 0.4;
  vec3 S = normalize(uCore);
  float sd = max(0.0, dot(d, S));
  col += vec3(1.0, 0.95, 0.85) * pow(sd, 600.0) * 2.2 + vec3(1.0, 0.9, 0.7) * pow(sd, 60.0) * 0.25;
  vec3 C = normalize(uPlanet);
  vec3 A = normalize(vec3(0.12, 1.0, 0.11));                  // pole / ring-plane normal (rings seen nearly edge-on)
  vec3 E1 = normalize(cross(A, vec3(0.0, 0.0, 1.0))), E2 = cross(A, E1);
  // planet hit
  float b = dot(d, C), disc = PR * PR - (1.0 - b * b);
  float tP = disc > 0.0 && b > 0.0 ? b - sqrt(disc) : 1e9;   // only in front of the viewer
  // ring hit (plane through the planet centre)
  float dn = dot(d, A), tR = abs(dn) > 1e-4 ? dot(C, A) / dn : -1.0;
  vec3 Y = d * tR; float rr = length(Y - C) / PR;
  vec4 ring = vec4(0.0);
  if (tR > 0.0 && rr > 1.22 && rr < 1.72) {
    float r1 = fbm(vec3(rr * 26.0, 0.0, 1.0)), r2 = n(vec3(rr * 140.0, 2.0, 0.0));
    float a = smoothstep(1.22, 1.3, rr) * smoothstep(1.72, 1.64, rr) * (0.2 + 0.8 * r1) * (0.7 + 0.3 * r2) * 0.65;
    a *= 1.0 - 0.85 * smoothstep(1.47, 1.49, rr) * smoothstep(1.54, 1.52, rr);   // a dark gap
    vec3 rc = mix(vec3(0.15, 0.2, 0.17), vec3(0.36, 0.43, 0.37), r1);
    // planet shadow on the ring
    float sb = dot(C - Y, S), sdist = length((C - Y) - S * sb);
    float shadow = sb > 0.0 && sdist < PR ? 0.15 : 1.0;
    ring = vec4(rc * (0.25 + 0.75 * shadow), clamp(a, 0.0, 0.9));
  }
  if (tP < 1e8) {
    vec3 X = d * tP, N = normalize(X - C);
    float lat = dot(N, A), lon = atan(dot(N, E2), dot(N, E1));
    float warp = fbm(N * 5.0) * 0.9 + fbm(N * 13.0 + 7.0) * 0.18;
    float k = fbm(vec3(lat * 22.0, lon * 1.5, 3.0) + warp);
    float w = asin(clamp(lat, -1.0, 1.0)) * 15.0 + warp * 2.4 + k * 1.3;
    vec3 pc = bandCol(w, k);
    // the great storm: a pale oval with a dark core
    vec2 st = vec2((lon - 0.7) * 1.1, (lat + 0.28) * 3.4); float sr = length(st);
    float swirl = fbm(vec3(st * 4.0 + vec2(sin(sr * 9.0), cos(sr * 9.0)) * 0.4, 5.0));
    pc = mix(pc, mix(vec3(0.78, 0.92, 0.6), vec3(0.12, 0.3, 0.22), smoothstep(0.35, 0.0, sr)) * (0.8 + swirl * 0.4), smoothstep(0.75, 0.45, sr));
    float lam = dot(N, S);
    float day = smoothstep(-0.12, 0.45, lam);
    float mu = clamp(dot(N, -d), 0.0, 1.0);
    vec3 lit = pc * (0.06 + 1.25 * day) * (0.45 + 0.55 * pow(mu, 0.35));
    lit += vec3(0.25, 0.9, 0.55) * pow(1.0 - mu, 3.0) * (0.15 + 0.85 * day) * 0.8;   // atmosphere at the limb
    lit += vec3(0.02, 0.07, 0.05) * (1.0 - day);                                   // faint night glow
    // ring shadow on the planet
    vec3 Z = X + S * (dot(C - X, A) / max(1e-4, dot(S, A))); float zr = length(Z - C) / PR;
    if (abs(dot(S, A)) > 1e-3 && zr > 1.22 && zr < 1.72 && dot(Z - X, S) > 0.0) lit *= 0.55;
    col = lit;
    if (ring.a > 0.0 && tR < tP) col = mix(col, ring.rgb, ring.a);
  } else {
    // atmosphere halo outside the disc
    float ang = acos(clamp(b, -1.0, 1.0)), edge = asin(PR);
    float halo = exp(-max(0.0, ang - edge) * 22.0) * step(edge, ang) * step(0.0, b);
    vec3 dirToEdge = dirOf(d - C * b);
    float litSide = 0.25 + 0.75 * smoothstep(-0.4, 0.6, dot(dirToEdge, S));
    col += vec3(0.3, 1.0, 0.6) * halo * 0.55 * litSide;
    if (ring.a > 0.0) col = mix(col, ring.rgb, ring.a);
  }
  return col;
}
#endif
// Ashfall Belt: a dim red sun behind a sky choked with ash. The belt itself is a broad band of rubble and dust
// lit orange from one side; smoke from the smelters drifts across it, and only a few stars get through.
#if THEME == 3
vec3 ashSky(vec3 d) {
  vec3 col = vec3(0.018, 0.011, 0.008);
  vec3 S = normalize(uCore);
  float sd = max(0.0, dot(d, S));
  vec3 B = normalize(vec3(0.18, 1.0, -0.32));                 // the belt's plane normal
  float lat = dot(d, B), band = exp(-lat * lat / 0.035);
  vec3 q = vec3(fbm(d * 2.4), fbm(d * 2.4 + 3.3), fbm(d * 2.4 + 7.9));
  float dust = fbm(d * 3.2 + q * 2.0);
  float lanes = smoothstep(0.45, 0.75, fbm(vec3(lat * 40.0, d.x * 3.0, d.z * 3.0) + 11.0));
  float dv = max(0.0, dust - 0.32) * 2.6 * (0.3 + band * 1.2);
  dv *= 1.0 - 0.6 * lanes * band;
  float lit = 0.35 + 0.65 * smoothstep(-0.4, 0.9, dot(d, S));
  col += mix(vec3(0.16, 0.07, 0.03), vec3(0.95, 0.52, 0.22), clamp(dv * lit, 0.0, 1.0)) * dv * 0.6 * lit;
  // grains of the belt: tiny lit rocks crowded into the band
  col += vec3(1.0, 0.7, 0.45) * star(d, 900.0, 0.985 - band * 0.05) * band * 0.45 * lit;
  // smelter smoke: slow dark-and-grey plumes over everything
  float smoke = smoothstep(0.42, 0.8, fbm(d * 1.5 + vec3(0.0, 9.0, 4.0) + q));
  col = mix(col, vec3(0.09, 0.07, 0.06) * (0.4 + 0.9 * lit), smoke * 0.55);
  // the red sun: a swollen disc in a wide glow, dimmed by the ash
  col += vec3(1.0, 0.42, 0.18) * pow(sd, 260.0) * 2.4 + vec3(1.0, 0.45, 0.2) * pow(sd, 24.0) * 0.45 + vec3(0.8, 0.3, 0.12) * pow(sd, 4.0) * 0.12;
  // a few stars through the gaps
  col += vec3(1.0, 0.85, 0.75) * star(d, 300.0, 0.997) * (1.0 - smoke) * (1.0 - band * 0.8);
  return col;
}
#endif
// Corvane: clean, cold navy space over the blue-white ocean world the anchorage orbits. Its night side glitters with
// coastal cities; a hard white-blue sun; far off, the pink smudge of Lyra's Veil, where the fleet went to die.
uniform vec3 uWorld;
#if THEME == 4
vec3 corvaneSky(vec3 d) {
  vec3 col = vec3(0.006, 0.010, 0.028);
  col += vec3(0.03, 0.06, 0.14) * smoothstep(0.42, 0.85, fbm(d * 2.0 + 17.0));
  vec3 V = normalize(vec3(-0.75, 0.32, 0.58));                  // Lyra's Veil, far away
  float vd = max(0.0, dot(d, V));
  float veil = pow(vd, 10.0) * (0.4 + 0.9 * fbm(d * 6.0 + 3.0));
  col += vec3(0.75, 0.2, 0.5) * veil * 0.55 + vec3(0.4, 0.15, 0.6) * pow(vd, 3.0) * 0.08;
  col += vec3(0.85, 0.92, 1.0) * star(d, 320.0, 0.9955);
  col += vec3(0.7, 0.8, 1.0) * star(d, 900.0, 0.991) * 0.4;
  vec3 S = normalize(uCore);
  float sd = max(0.0, dot(d, S));
  col += vec3(0.9, 0.95, 1.0) * pow(sd, 900.0) * 3.0 + vec3(0.6, 0.8, 1.0) * pow(sd, 40.0) * 0.35 + vec3(0.3, 0.5, 0.9) * pow(sd, 5.0) * 0.06;
  vec3 C = normalize(uWorld); const float WR = 0.55;
  float b = dot(d, C), disc = WR * WR - (1.0 - b * b);
  if (disc > 0.0 && b > 0.0) {
    vec3 X = d * (b - sqrt(disc)), N = normalize(X - C);
    float land = smoothstep(0.52, 0.6, fbm(N * 4.0 + 2.0));
    float cloud = smoothstep(0.5, 0.75, fbm(N * 7.0 + vec3(fbm(N * 3.0) * 2.0)));
    vec3 sea = mix(vec3(0.02, 0.10, 0.28), vec3(0.05, 0.22, 0.45), fbm(N * 12.0));
    vec3 pc = mix(sea, mix(vec3(0.22, 0.3, 0.2), vec3(0.6, 0.62, 0.58), fbm(N * 16.0)), land);
    pc = mix(pc, vec3(0.92, 0.95, 1.0), cloud * 0.85);
    float lam = dot(N, S), day = smoothstep(-0.1, 0.4, lam), mu = clamp(dot(N, -d), 0.0, 1.0);
    vec3 lit = pc * (0.03 + 1.2 * day) * (0.5 + 0.5 * pow(mu, 0.4));
    float city = star(N, 260.0, 0.93) * land * (1.0 - cloud) * (1.0 - day);
    lit += vec3(1.0, 0.75, 0.45) * city * 0.9;
    lit += vec3(0.35, 0.65, 1.0) * pow(1.0 - mu, 3.0) * (0.15 + 0.85 * day);
    col = lit;
  } else {
    float ang = acos(clamp(b, -1.0, 1.0)), edge = asin(WR);
    col += vec3(0.3, 0.6, 1.0) * exp(-max(0.0, ang - edge) * 26.0) * step(edge, ang) * step(0.0, b) * 0.6;
  }
  return col;
}
#endif
// Thrask Minor: low orbit over a heavyworld. The planet fills the lower sky: rust and tan bands of crushing air, dust
// storms, the orange glow of foundry cities on the night side and a thick hazy limb. Above, a dim red sun in brown space.
uniform vec3 uHeavy;
#if THEME == 5
vec3 thraskSky(vec3 d) {
  vec3 col = vec3(0.018, 0.010, 0.008);
  col += vec3(0.08, 0.04, 0.02) * smoothstep(0.45, 0.85, fbm(d * 2.2 + 9.0));
  col += vec3(1.0, 0.9, 0.8) * star(d, 300.0, 0.997);
  col += vec3(1.0, 0.8, 0.6) * star(d, 800.0, 0.993) * 0.3;
  vec3 S = normalize(uCore);
  float sd = max(0.0, dot(d, S));
  col += vec3(1.0, 0.7, 0.45) * pow(sd, 500.0) * 3.0 + vec3(1.0, 0.5, 0.25) * pow(sd, 24.0) * 0.4 + vec3(0.8, 0.35, 0.15) * pow(sd, 4.0) * 0.08;
  vec3 C = normalize(uHeavy); const float HR = 0.94;
  float b = dot(d, C), disc = HR * HR - (1.0 - b * b);
  float ang = acos(clamp(b, -1.0, 1.0)), edge = asin(HR);
  if (disc > 0.0 && b > 0.0) {
    vec3 X = d * (b - sqrt(disc)), N = normalize(X - C);
    float lat = N.y + 0.35 * N.x;
    float w = lat * 22.0 + fbm(N * 5.0) * 4.0 + fbm(N * 14.0) * 1.2;
    float t = 0.5 + 0.5 * sin(w);
    vec3 pc = mix(vec3(0.30, 0.13, 0.05), vec3(0.72, 0.48, 0.26), smoothstep(0.15, 0.85, t));
    pc = mix(pc, vec3(0.85, 0.72, 0.52), smoothstep(0.75, 1.0, t) * 0.6);
    float storm = smoothstep(0.62, 0.8, fbm(N * 9.0 + vec3(fbm(N * 4.0) * 3.0)));
    pc = mix(pc, vec3(0.9, 0.78, 0.6), storm * 0.5);
    float lam = dot(N, S), day = smoothstep(-0.15, 0.35, lam), mu = clamp(dot(N, -d), 0.0, 1.0);
    vec3 lit = pc * (0.05 + 1.1 * day) * (0.55 + 0.45 * pow(mu, 0.5));
    float city = star(N, 220.0, 0.9) * smoothstep(0.4, 0.6, fbm(N * 6.0 + 5.0)) * (1.0 - day);
    lit += vec3(1.0, 0.55, 0.2) * city * 1.1;
    // the thick air: haze toward the horizon
    lit = mix(lit, vec3(0.85, 0.55, 0.3) * (0.15 + 0.8 * day), pow(1.0 - mu, 2.5) * 0.85);
    col = lit;
  } else {
    float glow = exp(-max(0.0, ang - edge) * 9.0) * step(edge, ang);
    col += vec3(1.0, 0.6, 0.3) * glow * 0.55 + vec3(0.6, 0.35, 0.2) * exp(-max(0.0, ang - edge) * 2.5) * 0.12;
  }
  return col;
}
#endif
// Lyra B from inside its corona (Cinder Crown Forge): a star filling a third of the sky, boiling granulation, dark
// spots, limb darkening, a white-hot corona with streamers, prominence loops off the limb, and a red-black sky.
uniform vec3 uStar;
#if THEME == 6
vec3 cinderSky(vec3 d) {
  vec3 col = vec3(0.016, 0.006, 0.004);
  col += vec3(0.16, 0.04, 0.02) * smoothstep(0.42, 0.85, fbm(d * 2.0 + 3.0));
  col += vec3(1.0, 0.85, 0.7) * star(d, 300.0, 0.9975) * 0.8;
  vec3 S = normalize(uStar); const float SR = 0.36;
  float b = dot(d, S), ang = acos(clamp(b, -1.0, 1.0));
  if (ang < SR) {
    float k = ang / SR, mu = sqrt(max(0.0, 1.0 - k * k));
    vec3 P = normalize(d - S * b * 0.6);
    float gran = fbm(P * 40.0) * 0.6 + fbm(P * 11.0) * 0.4;
    float spots = smoothstep(0.66, 0.74, fbm(P * 6.0 + 17.0));
    vec3 surf = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.5), smoothstep(0.35, 0.75, gran));
    surf *= 1.0 - spots * 0.75;
    surf *= 0.35 + 0.65 * pow(mu, 0.45);  // limb darkening
    surf += vec3(1.0, 0.9, 0.7) * pow(mu, 6.0) * 0.6;
    col = surf * 1.2;
  } else {
    float e = ang - SR;
    vec3 P = dirOf(cross(d, S));
    float streak = fbm(P * 7.0 + vec3(e * 3.0)) * 0.7 + 0.3;
    col += vec3(1.0, 0.55, 0.2) * exp(-e * 9.0) * 0.95 * streak + vec3(1.0, 0.3, 0.08) * exp(-e * 2.6) * 0.35 + vec3(0.6, 0.12, 0.03) * exp(-e * 0.8) * 0.25;
    // prominences: bright looping filaments just off the limb
    float loop = fbm(d * 18.0 + 4.0);
    col += vec3(1.0, 0.35, 0.1) * smoothstep(0.62, 0.72, loop) * exp(-e * 22.0) * 2.0;
  }
  return col;
}
#endif
// The Silent Choir: deep blue nebula, cold and quiet. Torn cyan veils with dark dust lanes across them, a pale blue
// glow where the battle's dead star went out, and the remains of the 7th Fleet's last fight: a scatter of faint red
// points (beacons, still on) among the stars.
#if THEME == 7
vec3 choirSky(vec3 d) {
  vec3 col = vec3(0.006, 0.010, 0.026);
  vec3 q = vec3(fbm(d * 1.8 + 2.0), fbm(d * 1.8 + 7.3), fbm(d * 1.8 + 12.1));
  float dens = fbm(d * 2.3 + q * 2.8);
  float band = exp(-sq(dot(d, normalize(vec3(-0.35, 1.0, 0.25)))) / 0.12);
  float veil = max(0.0, dens - 0.34) * 2.4 * (0.35 + 1.1 * band);
  float lane = smoothstep(0.5, 0.72, fbm(d * 4.5 + 21.0));
  vec3 neb = mix(vec3(0.05, 0.16, 0.42), vec3(0.32, 0.72, 1.0), smoothstep(0.2, 0.9, fbm(d * 3.1 + 5.0)));
  col += neb * veil * (1.0 - lane * 0.85) * 0.75;
  col += vec3(0.25, 0.12, 0.55) * smoothstep(0.55, 0.85, fbm(d * 2.0 + 31.0)) * 0.18;
  vec3 C = normalize(uCore); float cd = max(0.0, dot(d, C));
  col += vec3(0.55, 0.8, 1.0) * pow(cd, 40.0) * 0.9 + vec3(0.2, 0.45, 0.9) * pow(cd, 6.0) * 0.25;
  col += vec3(0.85, 0.92, 1.0) * star(d, 300.0, 0.9972);
  col += vec3(0.6, 0.75, 1.0) * star(d, 760.0, 0.993) * 0.35;
  col += vec3(1.0, 0.15, 0.2) * star(d, 140.0, 0.9985) * 0.9 * (0.5 + band);
  return col;
}
#endif
// Halcyon Yards: a teal ocean world below, its night side crowded with the yards' city lights, and the sun just
// breaking over its limb: a hard white star, a gold streak along the horizon and a blue atmosphere rim. Deep blue
// space with a faint galactic band above.
uniform vec3 uYard; uniform vec3 uYardSun;
#if THEME == 8
vec3 halcyonSky(vec3 d) {
  vec3 col = vec3(0.004, 0.008, 0.022);
  float mw = exp(-sq(dot(d, normalize(vec3(0.35, 1.0, -0.25)))) / 0.05);
  col += vec3(0.18, 0.2, 0.36) * mw * smoothstep(0.35, 0.8, fbm(d * 5.0 + 3.0)) * 0.6;
  col += vec3(0.03, 0.06, 0.14) * smoothstep(0.45, 0.85, fbm(d * 1.7 + 50.0));
  col += vec3(0.85, 0.92, 1.0) * star(d, 320.0, 0.9962);
  col += vec3(0.7, 0.8, 1.0) * star(d, 820.0, 0.991) * (0.35 + mw * 0.5);
  vec3 S = normalize(uYardSun); float sd = max(0.0, dot(d, S));
  vec3 C = normalize(uYard); const float WR = 0.64;
  float b = dot(d, C), disc = WR * WR - (1.0 - b * b);
  if (disc > 0.0 && b > 0.0) {
    vec3 X = d * (b - sqrt(disc)), N = normalize(X - C);
    float land = smoothstep(0.55, 0.62, fbm(N * 3.6 + 9.0));
    float cloud = smoothstep(0.52, 0.78, fbm(N * 6.5 + vec3(fbm(N * 2.5) * 2.4)));
    vec3 sea = mix(vec3(0.01, 0.12, 0.16), vec3(0.04, 0.34, 0.38), fbm(N * 10.0));
    vec3 pc = mix(sea, mix(vec3(0.10, 0.16, 0.10), vec3(0.32, 0.30, 0.22), fbm(N * 14.0)), land);
    pc = mix(pc, vec3(0.9, 0.95, 1.0), cloud * 0.8);
    float lam = dot(N, S), day = smoothstep(-0.12, 0.45, lam), mu = clamp(dot(N, -d), 0.0, 1.0);
    vec3 lit = pc * (0.02 + 1.25 * day) * (0.5 + 0.5 * pow(mu, 0.4));
    // the yards' cities: dense gold lights on the land and the coasts, on the night side
    float city = (star(N, 300.0, 0.86) + star(N, 640.0, 0.9) * 0.6) * smoothstep(0.45, 0.62, fbm(N * 3.6 + 9.0)) * (1.0 - cloud * 0.8) * (1.0 - day);
    lit += vec3(1.0, 0.72, 0.35) * city * 1.2;
    // sunlight glinting off the sea near the terminator
    lit += vec3(1.0, 0.85, 0.6) * pow(max(0.0, dot(reflect(d, N), S)), 60.0) * (1.0 - land) * (1.0 - cloud) * 1.4;
    lit += vec3(0.3, 0.7, 1.0) * pow(1.0 - mu, 3.0) * (0.25 + 0.9 * day);
    col = lit;
  } else {
    float ang = acos(clamp(b, -1.0, 1.0)), edge = asin(WR), e = max(0.0, ang - edge);
    col += vec3(0.25, 0.6, 1.0) * exp(-e * 22.0) * step(edge, ang) * step(0.0, b) * 0.85;
    col += vec3(1.0, 0.8, 0.45) * exp(-e * 40.0) * step(0.0, b) * pow(max(0.0, dot(d, S)), 6.0) * 1.4;
  }
  // the sun on the limb: a hard white star, a warm halo and a streak along the horizon
  vec3 T = normalize(cross(C, S)); float along = abs(dot(d - S * dot(d, S), T)), across = abs(dot(d, normalize(cross(S, T))));
  col += vec3(1.0, 0.97, 0.9) * pow(sd, 1500.0) * 4.0 + vec3(1.0, 0.78, 0.42) * pow(sd, 60.0) * 0.6 + vec3(1.0, 0.6, 0.3) * pow(sd, 8.0) * 0.12;
  col += vec3(1.0, 0.75, 0.4) * exp(-across * 140.0) * exp(-along * 3.0) * step(0.0, dot(d, S)) * 0.5;
  return col;
}
#endif
void main() {
  vec3 d = normalize(vDir);
#if THEME == 8
  gl_FragColor = vec4(halcyonSky(d), 1.0);
#elif THEME == 7
  gl_FragColor = vec4(choirSky(d), 1.0);
#elif THEME == 6
  gl_FragColor = vec4(cinderSky(d), 1.0);
#elif THEME == 5
  gl_FragColor = vec4(thraskSky(d), 1.0);
#elif THEME == 4
  gl_FragColor = vec4(corvaneSky(d), 1.0);
#elif THEME == 3
  gl_FragColor = vec4(ashSky(d), 1.0);
#elif THEME == 2
  gl_FragColor = vec4(gasSky(d), 1.0);
#elif THEME == 1
  gl_FragColor = vec4(goldSky(d), 1.0);
#else
  vec3 q = vec3(fbm(d * 2.2), fbm(d * 2.2 + 5.2), fbm(d * 2.2 + 9.7));
  float dens = fbm(d * 2.6 + q * 2.6);
  float band = exp(-sq(dot(d, normalize(vec3(0.25, 1.0, 0.15)))) / 0.09);
  float core = pow(max(0.0, dot(d, normalize(uCore))), 6.0);
  float dust = smoothstep(0.52, 0.72, fbm(d * 5.0 + 11.0));
  float m = smoothstep(0.3, 0.7, fbm(d * 1.4 + 3.0));
  float v = max(0.0, dens - 0.36) * 2.6 * (0.25 + 0.95 * band + 1.3 * core);
  v *= 1.0 - 0.7 * dust;
  vec3 purple = mix(vec3(0.02, 0.008, 0.06), vec3(0.35, 0.12, 0.65), clamp(v, 0.0, 1.0));
  purple = mix(purple, vec3(0.85, 0.65, 1.0), clamp(v - 1.0, 0.0, 1.0));
  vec3 pink = mix(vec3(0.03, 0.008, 0.05), vec3(0.85, 0.22, 0.6), clamp(v, 0.0, 1.0));
  pink = mix(pink, vec3(1.0, 0.75, 0.9), clamp(v - 1.0, 0.0, 1.0));
  vec3 col = mix(purple, pink, m);
  col += vec3(1.0, 0.6, 0.85) * core * 0.55;
  #if THEME == 9
  {
    // the Lyra Nebula seen from inside the battlefield: deeper violet, a burnt-out haze of the old fight along the band,
    // and tracer-thin streaks frozen across the dust
    col = mix(col, vec3(col.b * 0.55, col.g * 0.4, col.b * 1.15), 0.55) * 0.8;
    float haze = smoothstep(0.45, 0.8, fbm(d * 3.4 + 40.0)) * band;
    col += vec3(0.45, 0.18, 0.75) * haze * 0.35;
    float streak = exp(-sq(fract(dot(d, normalize(vec3(0.7, 0.2, -0.5))) * 9.0 + fbm(d * 2.0) * 1.5) - 0.5) * 900.0);
    // in patches, not combed across the whole sky
    col += vec3(0.9, 0.55, 1.0) * streak * band * 0.09 * smoothstep(0.5, 0.72, fbm(d * 1.7 + 23.0));
  }
  #endif
  // stars
  vec3 c = floor(d * 380.0);
  float r = h(c);
  if (r > 0.9965) { vec3 cp = (c + 0.5) / 380.0; float dd = length(d - normalize(cp)) * 380.0; col += vec3(1.0, 0.92, 1.0) * smoothstep(0.6, 0.0, dd) * (0.6 + 2.5 * (r - 0.9965) / 0.0035); }
  gl_FragColor = vec4(col, 1.0);
#endif
}`;

export const CORE_DIR = new THREE.Vector3(0.6, 0.35, -0.7).normalize();
/** Jadeheart, the gas giant of Track 03 (sky direction) */
export const PLANET_DIR = new THREE.Vector3(-0.2, 0.08, -0.98).normalize();

/** Corvane, the ocean world under the anchorage (Track 05; sky direction) */
export const WORLD_DIR = new THREE.Vector3(0.1, -0.62, -0.78).normalize();
/** Thrask Minor, the heavyworld under Track 06 (sky direction of its centre: almost straight down) */
export const HEAVY_DIR = new THREE.Vector3(0.12, -0.96, 0.25).normalize();
/** Lyra B, the star the Cinder Crown burns in (Track 07; sky direction of its centre) */
export const STAR_DIR = new THREE.Vector3(0.55, 0.22, -0.8).normalize();
/** Halcyon's ocean world under the yards (Track 09; sky direction of its centre), and its sun, just over the limb */
export const YARD_DIR = new THREE.Vector3(0.15, -0.62, -0.77).normalize();
export const YARD_SUN = YARD_DIR.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0.2).normalize(), 0.74).normalize();
/** backdrops: 0 Lyra nebula, 1 Aurum gold dust, 2 Jadeheart gas giant, 3 Ashfall Belt, 4 Corvane, 5 Thrask Minor, 6 Lyra B's corona, 7 the Silent Choir, 8 Halcyon Yards */
export type SkyId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/**
 * Draw a sky into a cube render target. Each backdrop compiles as its own small shader (THEME picks one sky at compile
 * time): one shader holding every sky was big enough that Direct3D browsers (Chrome and Edge on Windows) took seconds
 * to compile it, long enough for the GPU watchdog to reset the GPU.
 */
/**
 * Draws a sky into a cube: all six faces at once (renderSky), or a face at a time with its shader compiled first in
 * the background (the menus, GameView.prepareTrack: a new sky at once stopped them while the shader compiled).
 */
export class SkyPainter {
  private scene = new THREE.Scene();
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.SphereGeometry(10, 64, 32);
  private cam: THREE.CubeCamera;
  constructor(readonly rt: THREE.WebGLCubeRenderTarget, theme: SkyId) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, defines: { THEME: theme },
      uniforms: { uCore: { value: CORE_DIR }, uPlanet: { value: PLANET_DIR }, uWorld: { value: WORLD_DIR }, uHeavy: { value: HEAVY_DIR }, uStar: { value: STAR_DIR }, uYard: { value: YARD_DIR }, uYardSun: { value: YARD_SUN } } });
    this.scene.add(new THREE.Mesh(this.geo, this.mat));
    this.cam = new THREE.CubeCamera(0.1, 100, rt);
  }
  /** all six faces now */
  all(renderer: THREE.WebGLRenderer) { this.cam.update(renderer, this.scene); }
  /** compile the shader as it will be drawn (into the cube), off the main thread where the browser can */
  compile(renderer: THREE.WebGLRenderer): Promise<unknown> {
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    renderer.setRenderTarget(this.rt, 0);
    try { return renderer.compileAsync(this.scene, this.cam.children[0] as THREE.Camera); } finally { renderer.setRenderTarget(was, face, mip); }
  }
  /** draw face i (0 to 5, in order) as CubeCamera.update does; the cube's mipmaps are made with the last */
  face(renderer: THREE.WebGLRenderer, i: number) {
    const cam = this.cam, tex = this.rt.texture;
    if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
    cam.updateMatrixWorld();
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), xr = renderer.xr.enabled;
    const auto = tex.mipmapsAutoUpdate;
    renderer.xr.enabled = false; if (i < 5) tex.mipmapsAutoUpdate = false;
    renderer.setRenderTarget(this.rt, i);
    renderer.render(this.scene, cam.children[i] as THREE.Camera);
    tex.mipmapsAutoUpdate = auto;
    renderer.setRenderTarget(was, face, mip); renderer.xr.enabled = xr;
  }
  dispose() { this.mat.dispose(); this.geo.dispose(); }
}

export function renderSky(renderer: THREE.WebGLRenderer, rt: THREE.WebGLCubeRenderTarget, theme: SkyId) {
  const p = new SkyPainter(rt, theme); p.all(renderer); p.dispose();
}

/** the cube a sky is drawn into (its render target goes in the texture's userData.rt) */
export function skyTarget(size: number) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rt.texture.userData.rt = rt;
  return rt;
}

/** Render a sky into a cubemap once; returns it for scene.background and lighting (its render target in userData.rt). */
export function makeSky(renderer: THREE.WebGLRenderer, size: number, theme: SkyId = 0): THREE.CubeTexture {
  const rt = skyTarget(size);
  renderSky(renderer, rt, theme);
  return rt.texture;
}
