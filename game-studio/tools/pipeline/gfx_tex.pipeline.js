  // ---- textured models (the engine's addition): position, normal, uv; indexed; one bind group per material
  const texMod = device.createShaderModule({ code: TEX });
  const bglM = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: 2, buffer: {} }, { binding: 1, visibility: 2, texture: {} }, { binding: 2, visibility: 2, texture: {} },
    { binding: 3, visibility: 2, texture: {} }, { binding: 4, visibility: 2, sampler: {} }] });
  const vbufT = [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] }];
  const layoutTex = device.createPipelineLayout({ bindGroupLayouts: [bglG, bglO, bglS, bglM] });
  const mkTex = (blended) => device.createRenderPipeline({
    layout: layoutTex, vertex: { module: texMod, entryPoint: 'vsTex', buffers: vbufT },
    fragment: { module: texMod, entryPoint: 'fsTex', targets: [blended ? { format: HDR, blend } : { format: HDR }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: !blended, depthCompare: 'less' },
    multisample: { count: SAMPLES },
  });
  const pTex = mkTex(false), pTexBlend = mkTex(true);
  const pTexShadow = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bglG, bglO] }),
    vertex: { module: texMod, entryPoint: 'vsTexShadow', buffers: vbufT },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2.5 },
  });
  const texSmp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: opts.aniso || 4 });
  const solid = (r, g, b, a) => { const t = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); device.queue.writeTexture({ texture: t }, new Uint8Array([r, g, b, a]), {}, [1, 1]); return t; };
  const texWhite = solid(255, 255, 255, 255), texFlat = solid(128, 128, 255, 255);
  // an image (ImageBitmap, canvas) as a texture with its full mip chain; each level is a resize of the one above it
  async function texture(src, mips = true) {
    const w = src.width, h = src.height, levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    const t = device.createTexture({ size: [w, h], mipLevelCount: levels, format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    device.queue.copyExternalImageToTexture({ source: src }, { texture: t }, [w, h]);
    let cur = src;
    for (let l = 1; l < levels; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l);
      const b = await createImageBitmap(cur, { resizeWidth: lw, resizeHeight: lh, resizeQuality: 'medium', colorSpaceConversion: 'none' });
      device.queue.copyExternalImageToTexture({ source: b }, { texture: t, mipLevel: l }, [lw, lh]);
      if (cur !== src) cur.close?.(); cur = b;
    }
    if (cur !== src) cur.close?.();
    return t;
  }
  // m: { base [r,g,b,a] (display-referred), albedo, orm, normal (textures), ao, rough, metal, bump (scales), emissive [r,g,b], blend }
  function material(m = {}) {
    const data = new Float32Array(12);
    data.set(m.base || [1, 1, 1, 1], 0); data[4] = m.ao ?? 0; data[5] = m.rough ?? 1; data[6] = m.metal ?? 1; data[7] = m.bump ?? 1; if (m.emissive) data.set(m.emissive, 8);
    const buf = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buf, 0, data);
    const bind = device.createBindGroup({ layout: bglM, entries: [
      { binding: 0, resource: { buffer: buf } }, { binding: 1, resource: (m.albedo || texWhite).createView() }, { binding: 2, resource: (m.orm || texWhite).createView() },
      { binding: 3, resource: (m.normal || texFlat).createView() }, { binding: 4, resource: texSmp }] });
    return { bind, blend: !!m.blend, destroy() { buf.destroy(); } };
  }
  // verts: Float32Array of pos3 normal3 uv2; indices: Uint16Array or Uint32Array
  function texMesh(verts, indices) {
    const vb = device.createBuffer({ size: Math.max(32, verts.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(vb, 0, verts);
    const u16 = indices instanceof Uint16Array, bytes = indices.byteLength + (-indices.byteLength & 3);
    const ib = device.createBuffer({ size: Math.max(4, bytes), usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    if (indices.byteLength === bytes) device.queue.writeBuffer(ib, 0, indices); else { const pad = new Uint8Array(bytes); pad.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength)); device.queue.writeBuffer(ib, 0, pad); }
    return { vb, ib, count: indices.length, format: u16 ? 'uint16' : 'uint32', destroy() { vb.destroy(); ib.destroy(); } };
  }
