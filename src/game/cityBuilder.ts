import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export const CHUNK_LENGTH = 36;
export const CHUNK_COUNT = 6;

export function buildCityChunk(
  chunkIndex: number,
  textures: ProceduralTextures
): THREE.Group {
  const chunk = new THREE.Group();

  // 1. Track Bed (3 lanes wide = 9.8m)
  const trackGeo = new THREE.PlaneGeometry(10.2, CHUNK_LENGTH);
  const trackMat = new THREE.MeshStandardMaterial({
    map: textures.trackBed,
    roughness: 0.88,
    metalness: 0.12,
  });
  const trackBed = new THREE.Mesh(trackGeo, trackMat);
  trackBed.rotation.x = -Math.PI / 2;
  trackBed.position.y = 0;
  trackBed.receiveShadow = true;
  chunk.add(trackBed);

  // 2. Left & Right Raised Sidewalk Platforms (offset Y = 0.25 to avoid Z-fighting)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.82,
    metalness: 0.05,
  });

  const sidewalkWidth = 10;
  for (const side of [-1, 1] as const) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(sidewalkWidth, 0.36, CHUNK_LENGTH),
      sidewalkMat
    );
    sw.position.set(side * (5.1 + sidewalkWidth / 2), 0.16, 0);
    sw.receiveShadow = true;
    chunk.add(sw);

    // Outer ground horizon extension so city never floats in a void
    const groundExt = new THREE.Mesh(
      new THREE.PlaneGeometry(46, CHUNK_LENGTH),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.95,
      })
    );
    groundExt.rotation.x = -Math.PI / 2;
    groundExt.position.set(side * 32, -0.04, 0);
    chunk.add(groundExt);
  }

  // 3. Overhead Transit Catenary Portal Arch (once per chunk)
  const archSteelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.45,
    metalness: 0.72,
  });
  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 6.2, 0.38), archSteelMat);
    pillar.position.set(side * 5.4, 3.1, 0);
    chunk.add(pillar);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.32, 0.32), archSteelMat);
  crossBeam.position.set(0, 6.05, 0);
  chunk.add(crossBeam);

  // Accent amber signal lights on portal arch
  const signalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
  });
  for (const lx of [-3.0, 0, 3.0]) {
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.38), signalMat);
    sig.position.set(lx, 5.88, 0);
    chunk.add(sig);
  }

  // 4. Streetlamps & Planter Trees along sidewalks
  const lampPostMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.75,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.6,
  });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafColors = [0x15803d, 0x16a34a, 0x0d9488];

  for (const zOff of [-9, 9]) {
    for (const side of [-1, 1] as const) {
      // Streetlamp
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 8), lampPostMat);
      pole.position.set(side * 6.35, 2.5, zOff);
      chunk.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.09), lampPostMat);
      arm.position.set(side * 5.95, 4.75, zOff);
      chunk.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.22), bulbMat);
      bulb.position.set(side * 5.65, 4.68, zOff);
      chunk.add(bulb);

      // Stylized urban tree planter between lamps
      const treeZ = zOff + 4.5;
      const planter = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.42, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
      );
      planter.position.set(side * 7.6, 0.52, treeZ);
      chunk.add(planter);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.35, 7), trunkMat);
      trunk.position.set(side * 7.6, 1.35, treeZ);
      chunk.add(trunk);

      const foliageMat = new THREE.MeshStandardMaterial({
        color: leafColors[(chunkIndex + (side > 0 ? 1 : 0)) % leafColors.length],
        roughness: 0.82,
      });
      const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), foliageMat);
      canopy1.position.set(side * 7.6, 2.35, treeZ);
      chunk.add(canopy1);

      const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), foliageMat);
      canopy2.position.set(side * 7.5, 3.05, treeZ + 0.15);
      chunk.add(canopy2);
    }
  }

  // 5. Skyscrapers & Mid-rise Urban Buildings flanking both sides
  const roofCapMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.75,
    metalness: 0.25,
  });

  for (const side of [-1, 1] as const) {
    // 3 buildings per side per 36m chunk
    for (let b = 0; b < 3; b++) {
      const seed = (chunkIndex * 13 + b * 7 + (side > 0 ? 5 : 2)) % 97;
      const bWidth = 6.5 + (seed % 4);
      const bDepth = 9.5 + (seed % 2);
      const bHeight = 14 + ((seed * 3) % 24);
      const zPos = -12 + b * 12;
      const xPos = side * (9.2 + bWidth / 2 + (seed % 3) * 0.4);

      const facadeTex = textures.buildingFacades[(chunkIndex + b + (side > 0 ? 2 : 0)) % textures.buildingFacades.length];
      const wallMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        roughness: 0.6,
        metalness: 0.2,
      });

      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(bWidth, bHeight, bDepth),
        [wallMat, wallMat, roofCapMat, roofCapMat, wallMat, wallMat]
      );
      tower.position.set(xPos, bHeight / 2 + 0.3, zPos);
      tower.receiveShadow = true;
      chunk.add(tower);

      // Architectural setback crown or rooftop water tank/beacon
      if (seed % 2 === 0) {
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(bWidth * 0.65, 2.8, bDepth * 0.65),
          wallMat
        );
        crown.position.set(xPos, bHeight + 1.7, zPos);
        chunk.add(crown);

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.12, 3.2, 6),
          archSteelMat
        );
        spire.position.set(xPos, bHeight + 4.5, zPos);
        chunk.add(spire);
      } else {
        // Warm glowing storefront awning at street level
        const awningColor = seed % 3 === 0 ? 0xf59e0b : seed % 3 === 1 ? 0x06b6d4 : 0xef4444;
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.28, bDepth * 0.72),
          new THREE.MeshStandardMaterial({
            color: awningColor,
            emissive: awningColor,
            emissiveIntensity: 0.35,
            roughness: 0.4,
          })
        );
        awning.position.set(xPos - side * (bWidth / 2 + 0.45), 3.3, zPos);
        chunk.add(awning);
      }
    }
  }

  return chunk;
}
