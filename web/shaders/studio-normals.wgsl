// Angle-weighted normals. Each invocation owns one triangle corner.
@group(0) @binding(0) var<storage,read> corners: array<vec4f>;
@group(0) @binding(1) var<storage,read> ranges: array<vec2u>;
@group(0) @binding(2) var<storage,read> adjacent: array<u32>;
@group(0) @binding(3) var<storage,read_write> outputNormals: array<vec4f>;

@compute @workgroup_size(64)
fn shade(@builtin(global_invocation_id) gid: vec3u) {
 let i = gid.x;
 if (i >= arrayLength(&corners)) { return; }
 let n = corners[i].xyz;
 let span = ranges[i];
 let step = max(1u, (span.y + 127u) / 128u);
 var sum = vec3f(0);
 for (var j = 0u; j < span.y; j += step) {
  let other = corners[adjacent[span.x+j]];
  if (dot(n,other.xyz) > 0.707107) { sum += other.xyz * other.w; }
 }
 var normal = n;
 if (dot(sum,sum) > 0.0) { normal = normalize(sum); }
 outputNormals[i] = vec4f(normal,1);
}
