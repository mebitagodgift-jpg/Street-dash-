import * as THREE from 'three';
import { CharacterProfile } from './types';
import { ProceduralTextures } from './textures';

export interface RunnerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  shadow: THREE.Mesh;
}

export function buildRunnerCharacter(
  profile: CharacterProfile,
  shadowTexture: THREE.CanvasTexture
): RunnerRig {
  const root = new THREE.Group();

  // Contact shadow disc grounded at y = 0.02
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.92;
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: profile.jacketColor,
    roughness: 0.65,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: profile.accentColor,
    roughness: 0.35,
    metalness: 0.35,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: profile.pantsColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const sneakerMat = new THREE.MeshStandardMaterial({
    color: profile.sneakerColor,
    roughness: 0.45,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: profile.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.14,
    metalness: 0.72,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: profile.capColor,
    roughness: 0.6,
    metalness: 0.1,
  });

  // 1. Torso Jacket (primary silhouette)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), jacketMat);
  torso.position.y = 0.25;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 2. Jacket Chest Stripe & Collar Accent
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.34), accentMat);
  chestStripe.position.set(0, 0.36, 0);
  bodyGroup.add(chestStripe);

  // 3. Sleek Street Dash Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.18), new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.5,
  }));
  pack.position.set(0, 0.28, 0.22);
  pack.castShadow = true;
  bodyGroup.add(pack);

  const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.04), accentMat);
  packStrip.position.set(0, 0.36, 0.31);
  bodyGroup.add(packStrip);

  // 4. Head Group (Neck + Head + Visor + Cap)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.y = 0.18;
  head.castShadow = true;
  headGroup.add(head);

  // Stylized Visor Shades (facing forward -Z)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.11, 0.12), visorMat);
  visor.position.set(0, 0.21, -0.17);
  headGroup.add(visor);

  // Cap Crown + Backward Brim
  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.14, 0.41), capMat);
  capCrown.position.set(0, 0.38, 0.01);
  capCrown.castShadow = true;
  headGroup.add(capCrown);

  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.24), accentMat);
  capBrim.position.set(0, 0.34, 0.24);
  headGroup.add(capBrim);

  // Side Headphones
  const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), accentMat);
  earL.rotation.z = Math.PI / 2;
  earL.position.set(-0.22, 0.2, 0);
  headGroup.add(earL);

  const earR = earL.clone();
  earR.position.x = 0.22;
  headGroup.add(earR);

  // 5. Left & Right Arms
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 0.5, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.16), jacketMat);
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.13), skinMat);
    forearm.position.y = -0.4;
    pivot.add(forearm);

    const wristband = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.15), accentMat);
    wristband.position.y = -0.32;
    pivot.add(wristband);

    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyGroup.add(leftArm, rightArm);

  // 6. Left & Right Articulated Legs
  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.15, -0.05, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.22), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.42, 0);
    hipPivot.add(shinPivot);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.2), pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;
    shinPivot.add(shin);

    // Chunky high-top sneaker
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.34), sneakerMat);
    shoe.position.set(0, -0.39, -0.05);
    shoe.castShadow = true;
    shinPivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.36), accentMat);
    sole.position.set(0, -0.44, -0.05);
    shinPivot.add(sole);

    return { hipPivot, shinPivot };
  };

  const leftLegBuilt = buildLeg(-1);
  const rightLegBuilt = buildLeg(1);
  bodyGroup.add(leftLegBuilt.hipPivot, rightLegBuilt.hipPivot);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg: leftLegBuilt.hipPivot,
    rightLeg: rightLegBuilt.hipPivot,
    leftShin: leftLegBuilt.shinPivot,
    rightShin: rightLegBuilt.shinPivot,
    shadow,
  };
}

export function buildTrainCar(
  liveryIndex: number,
  hasRamp: boolean,
  isMoving: boolean,
  textures: ProceduralTextures
): THREE.Group {
  const group = new THREE.Group();
  const liveryTex = textures.trainLiveries[liveryIndex % textures.trainLiveries.length];

  const length = 15.5;
  const width = 2.55;
  const height = 3.25;

  // Materials
  const sideMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.38,
    metalness: 0.42,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.52,
    metalness: 0.45,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.7,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.14,
    metalness: 0.72,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isMoving ? 0xfef08a : 0xfde047,
    emissiveIntensity: isMoving ? 2.4 : 0.7,
    roughness: 0.2,
  });

  // 1. Main body hull
  const bodyGeo = new THREE.BoxGeometry(width, height - 0.45, length);
  const body = new THREE.Mesh(bodyGeo, [
    sideMat,
    sideMat,
    roofMat,
    darkMetalMat,
    roofMat,
    roofMat,
  ]);
  body.position.y = (height - 0.45) / 2 + 0.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2. Undercarriage chassis + bogies
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.45, length - 0.4), darkMetalMat);
  chassis.position.y = 0.23;
  group.add(chassis);

  for (const bz of [-5.2, 5.2]) {
    for (const bx of [-1.05, 1.05]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12), darkMetalMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(bx, 0.32, bz);
      group.add(wheel);
    }
  }

  // 3. Front Cab Nose (facing +Z toward incoming player)
  const frontZ = length / 2;
  const cabPanel = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.94, 2.35, 0.4),
    new THREE.MeshStandardMaterial({
      color: liveryIndex === 2 ? 0x1e293b : 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.5,
    })
  );
  cabPanel.position.set(0, 1.8, frontZ + 0.12);
  cabPanel.castShadow = true;
  group.add(cabPanel);

  // Front windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.95, 0.12), glassMat);
  windshield.position.set(0, 2.28, frontZ + 0.3);
  group.add(windshield);

  // Destination LED header bar
  const destBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.24, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x090d16,
      emissive: isMoving ? 0xf59e0b : 0x38bdf8,
      emissiveIntensity: 1.4,
    })
  );
  destBar.position.set(0, 2.9, frontZ + 0.3);
  group.add(destBar);

  // Dual glowing headlights
  for (const hx of [-0.78, 0.78]) {
    const light = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), headlightMat);
    light.rotation.x = Math.PI / 2;
    light.position.set(hx, 1.05, frontZ + 0.32);
    group.add(light);
  }

  // Front warning bumper
  const bumper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.98, 0.28, 0.25),
    new THREE.MeshStandardMaterial({
      map: textures.hazardYellow,
      roughness: 0.5,
    })
  );
  bumper.position.set(0, 0.58, frontZ + 0.3);
  group.add(bumper);

  // 4. Roof HVAC Pods & Rails
  for (const rz of [-4.2, 0, 4.2]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 2.1), roofMat);
    hvac.position.set(0, height + 0.12, rz);
    hvac.castShadow = true;
    group.add(hvac);
  }

  // 5. Optional Boarding Ramp (placed at front +Z end so player can run onto roof!)
  if (hasRamp) {
    const rampLen = 5.4;
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(rampLen, 0);
    rampShape.lineTo(rampLen, height);
    rampShape.closePath();

    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: width - 0.16,
      bevelEnabled: false,
    });
    // Rotate so width is along X and slope rises from +Z (front) up toward train roof
    rampGeo.translate(0, 0, -(width - 0.16) / 2);
    rampGeo.rotateY(Math.PI / 2);

    const rampMat = new THREE.MeshStandardMaterial({
      map: textures.hazardYellow,
      roughness: 0.55,
      metalness: 0.2,
    });
    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    // After rotateY(PI/2), local X->-Z, so slope from z = frontZ + rampLen (y=0) up to z = frontZ (y=height)
    rampMesh.position.set(0, 0, frontZ + rampLen);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
  }

  return group;
}

export function buildLowBarrier(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.75,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.hazardOrange,
    roughness: 0.5,
    metalness: 0.1,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Left & Right A-frame legs
  for (const lx of [-0.95, 0.95]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.02, 0.1), metalMat);
    legF.position.set(lx, 0.5, 0.18);
    legF.rotation.x = 0.22;
    legF.castShadow = true;
    group.add(legF);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.02, 0.1), metalMat);
    legB.position.set(lx, 0.5, -0.18);
    legB.rotation.x = -0.22;
    legB.castShadow = true;
    group.add(legB);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 10), beaconMat);
    beacon.position.set(lx, 1.12, 0);
    group.add(beacon);
  }

  // Main horizontal striped plank
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.48, 0.14), plankMat);
  plank.position.set(0, 0.78, 0);
  plank.castShadow = true;
  group.add(plank);

  return group;
}

export function buildHighGantry(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.8,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: textures.hazardYellow,
    roughness: 0.45,
    metalness: 0.15,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.4,
  });

  // Left & right tall stanchion poles (wide enough for lane)
  for (const px of [-1.22, 1.22]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.9, 10), postMat);
    pole.position.set(px, 1.45, 0);
    pole.castShadow = true;
    group.add(pole);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.44), postMat);
    base.position.set(px, 0.07, 0);
    group.add(base);
  }

  // Overhead crossbar placed at y = 1.35..2.85 (leaving clear 1.35m tunnel underneath to slide!)
  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.42, 0.24), beamMat);
  lowerBeam.position.set(0, 1.56, 0);
  lowerBeam.castShadow = true;
  group.add(lowerBeam);

  const upperSign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 0.18), signMat);
  upperSign.position.set(0, 2.24, 0);
  upperSign.castShadow = true;
  group.add(upperSign);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.12, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.2,
    })
  );
  trim.position.set(0, 2.24, 0);
  group.add(trim);

  return group;
}

export function buildFullBlockade(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.85,
    metalness: 0.05,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardOrange,
    roughness: 0.5,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });

  // Heavy jersey concrete base
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.85, 0.65), concreteMat);
  base.position.y = 0.425;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Tall blockade fence panel
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.28, 1.5, 0.2), hazardMat);
  wall.position.y = 1.6;
  wall.castShadow = true;
  group.add(wall);

  // Steel posts & top strobe bar
  for (const px of [-1.14, 1.14]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.26), frameMat);
    post.position.set(px, 1.225, 0);
    group.add(post);
  }

  const strobe = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.16, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.8,
    })
  );
  strobe.position.y = 2.45;
  group.add(strobe);

  return group;
}

export function buildGoldCoin(
  coinMat: THREE.Material,
  innerMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Outer beveled gold rim
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.11, 20), coinMat);
  rim.rotation.x = Math.PI / 2;
  group.add(rim);

  // Recessed inner face
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.13, 20), innerMat);
  face.rotation.x = Math.PI / 2;
  group.add(face);

  // Center raised diamond bar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.16), coinMat);
  group.add(bar);

  return group;
}
