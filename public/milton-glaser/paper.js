'use strict';
window.ZinePaper = (() => {
  const H = 4 / 3;
  // Texture numbers identify the original exports. The portrait is the final design.
  const artwork = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 24];
  const pageCount = artwork.length;
  const leaves = pageCount / 2;
  const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const stackZ = n => 0.006 + n * 0.0038;
  const pagePath = n => 'pages/' + String(artwork[n-1]).padStart(2, '0') + '.webp';

  const stackPage = (side, count) => side < 0 ? count * 2 : pageCount + 1 - count * 2;

  const hingeHeight = .009;
  const restAngle = count => Math.asin(stackZ(count) - hingeHeight);
  const originHeight = (s,z) => hingeHeight + s*(z-hingeHeight);
  function restPoint(side,count,s,v) {
    return [side*s*Math.cos(restAngle(count)), (v-.5)*H, originHeight(s,stackZ(count))];
  }

  // A cylindrical bend is an isometry of the flat sheet. Its axis runs
  // diagonally across the page, outside the spine. Before and after the
  // circular arc the surface continues along its tangent plane.
  function bendPose(turn,n) {
    const {side,p,skew} = turn;
    const from = side>0 ? leaves-n : n;
    const to = (side>0 ? n : leaves-n)+1;
    const wave = Math.sin(Math.PI*p);
    const hinge = mix(restAngle(from), Math.PI-restAngle(to), p) - .78*wave;
    const nx = Math.cos(skew), ny = Math.sin(skew);
    const crease = Math.abs(ny)*H/2 + nx*(.055+.52*(1-p)**2);
    const radius = .22+.065*wave;
    const angle = Math.min(2.08*wave, .93*(Math.PI-hinge));
    return {side,nx,ny,crease,radius,angle,arc:radius*angle,cosH:Math.cos(hinge),sinH:Math.sin(hinge)};
  }
  function sheetPoint(s,v,pose) {
    const {nx,ny,radius,angle,arc,cosH,sinH} = pose;
    const y = (v-.5)*H, d = Math.max(0,nx*s+ny*y-pose.crease);
    const a = Math.min(d/radius,angle), after = Math.max(0,d-arc);
    const shift = radius*Math.sin(a)+after*Math.cos(a)-d;
    const lift = radius*(1-Math.cos(a))+after*Math.sin(a);
    const x = s+nx*shift;
    return [pose.side*(cosH*x-sinH*lift), y+ny*shift, hingeHeight+sinH*x+cosH*lift];
  }

  function config(n, turn = null) {
    if (!turn) return { left:n, right:leaves - n, opened:n };
    const {side, p} = turn;
    return { left:n - (side < 0 ? 1 : 0), right:leaves - n - (side > 0 ? 1 : 0), opened:n + side * p };
  }
  function camera(width, height, opened) {
    const left = clamp(opened), right = clamp(leaves - opened);
    const open = Math.min(left, right);
    const center = (smooth(right) - smooth(left)) / 2;
    const scale = Math.min(height * .79 / H, width * .87 / (1 + smooth(open)));
    return { width, height, center, scale };
  }
  function project(x, y, z, cam) {
    const depth = z * .99756 - y * .06976;
    const w = 1 - depth / 6.5;
    return { x:cam.width / 2 + (cam.offsetX ?? 0) + (x - cam.center) * cam.scale / w,
             y:cam.height / 2 + (cam.offsetY ?? 0) - (y * .99756 + z * .06976) * cam.scale / w };
  }
  function heldPoint(turn,n) {
    return sheetPoint(turn.sGrip,turn.grip,bendPose(turn,n));
  }
  return {H, leaves, pageCount, stackPage, clamp, mix, smooth, stackZ, pagePath,
    config, camera, project, originHeight, restPoint, bendPose, sheetPoint, heldPoint};
})();
