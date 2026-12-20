/** Procedural stylized 3D companion rigs (toy/figurine aesthetic) built with Three.js. */
import { BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, OctahedronGeometry, PerspectiveCamera, Scene, SphereGeometry, TorusGeometry, } from 'three';
import { addToyLighting, createResourceCollector, makeToyMaterial } from "../scene3d/materials.js";
function makeMat(hex, roughness = 0.48, metalness = 0.06, extras) {
    return makeToyMaterial(hex, {
        roughness,
        metalness,
        ...(extras?.transparent !== undefined ? { transparent: extras.transparent } : {}),
        ...(extras?.opacity !== undefined ? { opacity: extras.opacity } : {}),
        ...(extras?.emissive !== undefined ? { emissive: extras.emissive } : {}),
        ...(extras?.emissiveIntensity !== undefined ? { emissiveIntensity: extras.emissiveIntensity } : {}),
    });
}
function buildFaceFeatures(head, c, options) {
    const eyeMat = c.mat(makeMat(options.inkHex, 0.2, 0.1));
    const shineMat = c.mat(makeMat(0xffffff, 0.1, 0, { emissive: 0xffffff, emissiveIntensity: 0.35 }));
    const blushMat = c.mat(makeMat(options.blushHex, 0.7, 0, { transparent: true, opacity: 0.55 }));
    const smileMat = c.mat(makeMat(0x8e3f3f, 0.4, 0.05));
    const openMouthMat = c.mat(makeMat(0xc95555, 0.45, 0.02));
    const tongueMat = c.mat(makeMat(0xf4978e, 0.5, 0));
    const eyeGeo = c.geo(new SphereGeometry(0.085, 16, 16));
    const shineGeo = c.geo(new SphereGeometry(0.028, 10, 10));
    const happyEyeGeo = c.geo(new TorusGeometry(0.085, 0.024, 10, 20, Math.PI));
    const leftEye = new Group();
    leftEye.position.set(-options.eyeSep, options.eyeY, options.z);
    const leftOrb = new Mesh(eyeGeo, eyeMat);
    leftOrb.scale.set(1, 1.08, 0.72);
    const leftShine = new Mesh(shineGeo, shineMat);
    leftShine.position.set(0.028, 0.03, 0.058);
    leftEye.add(leftOrb, leftShine);
    const rightEye = new Group();
    rightEye.position.set(options.eyeSep, options.eyeY, options.z);
    const rightOrb = new Mesh(eyeGeo, eyeMat);
    rightOrb.scale.set(1, 1.08, 0.72);
    const rightShine = new Mesh(shineGeo, shineMat);
    rightShine.position.set(0.028, 0.03, 0.058);
    rightEye.add(rightOrb, rightShine);
    const happyEyes = new Group();
    const leftArc = new Mesh(happyEyeGeo, eyeMat);
    leftArc.position.set(-options.eyeSep, options.eyeY - 0.02, options.z + 0.01);
    const rightArc = new Mesh(happyEyeGeo, eyeMat);
    rightArc.position.set(options.eyeSep, options.eyeY - 0.02, options.z + 0.01);
    happyEyes.add(leftArc, rightArc);
    happyEyes.visible = false;
    // Cheeks
    const blushGeo = c.geo(new SphereGeometry(0.085, 14, 12));
    const leftBlush = new Mesh(blushGeo, blushMat);
    leftBlush.position.set(-options.eyeSep - 0.12, options.eyeY - 0.14, options.z - 0.06);
    leftBlush.scale.set(1.2, 0.65, 0.35);
    const rightBlush = new Mesh(blushGeo, blushMat);
    rightBlush.position.set(options.eyeSep + 0.12, options.eyeY - 0.14, options.z - 0.06);
    rightBlush.scale.set(1.2, 0.65, 0.35);
    // Optional cute animal nose
    if (options.noseHex !== undefined) {
        const nose = new Mesh(c.geo(new SphereGeometry(0.075, 14, 12)), c.mat(makeMat(options.noseHex, 0.25, 0.1)));
        nose.position.set(0, options.eyeY - 0.11, options.z + 0.06);
        nose.scale.set(1.25, 0.85, 0.85);
        head.add(nose);
    }
    // Closed smile arc
    const mouthClosed = new Mesh(c.geo(new TorusGeometry(0.095, 0.022, 10, 20, Math.PI)), smileMat);
    mouthClosed.rotation.z = Math.PI;
    mouthClosed.position.set(0, options.mouthY + 0.025, options.z + 0.015);
    // Open speaking mouth cavity + tongue
    const mouthOpen = new Group();
    mouthOpen.position.set(0, options.mouthY - 0.01, options.z + 0.01);
    const cavity = new Mesh(c.geo(new SphereGeometry(0.11, 16, 14)), openMouthMat);
    cavity.scale.set(1.15, 0.9, 0.45);
    const tongue = new Mesh(c.geo(new SphereGeometry(0.068, 12, 10)), tongueMat);
    tongue.position.set(0, -0.045, 0.03);
    tongue.scale.set(1.1, 0.55, 0.45);
    mouthOpen.add(cavity, tongue);
    mouthOpen.visible = false;
    head.add(leftEye, rightEye, happyEyes, leftBlush, rightBlush, mouthClosed, mouthOpen);
    return { leftEye, rightEye, happyEyes, mouthClosed, mouthOpen };
}
/** Build a complete Three.js scene and animated 3D figurine for one companion persona.
 * @param character - Selected companion persona.
 * @returns Scene, camera, per-frame updater and resource disposer.
 */
function buildCompanionRig(character, c) {
    const scene = new Scene();
    const camera = new PerspectiveCamera(24, 1, 0.1, 30);
    camera.position.set(0, 0.42, character === 'astronaut' ? 4.94 : 4.62);
    camera.lookAt(0, character === 'astronaut' ? 0.48 : 0.39, 0);
    // Soft studio lighting so figures stay luminous in both light and dark UI themes
    addToyLighting(scene);
    const root = new Group();
    scene.add(root);
    const characterGroup = new Group();
    root.add(characterGroup);
    const bodyGroup = new Group();
    characterGroup.add(bodyGroup);
    const headPivot = new Group();
    headPivot.position.set(0, 0.42, 0);
    bodyGroup.add(headPivot);
    const leftArmPivot = new Group();
    leftArmPivot.position.set(-0.56, 0.06, 0.04);
    bodyGroup.add(leftArmPivot);
    const rightArmPivot = new Group();
    rightArmPivot.position.set(0.56, 0.06, 0.04);
    bodyGroup.add(rightArmPivot);
    let tailPivot;
    let antennaTipMat;
    let face;
    const armGeo = c.geo(new CapsuleGeometry(0.125, 0.28, 10, 16));
    const handGeo = c.geo(new SphereGeometry(0.11, 14, 14));
    const footGeo = c.geo(new SphereGeometry(0.145, 16, 14));
    if (character === 'teacher') {
        const skinMat = c.mat(makeMat(0xfde1ca, 0.46, 0.02));
        const hairMat = c.mat(makeMat(0x523b32, 0.56, 0.05));
        const sweaterMat = c.mat(makeMat(0x4f7eb0, 0.62, 0.02));
        const shirtMat = c.mat(makeMat(0xf9f6ef, 0.5, 0.02));
        const tieMat = c.mat(makeMat(0xe2795e, 0.48, 0.04));
        const frameMat = c.mat(makeMat(0x4b403c, 0.25, 0.55));
        const lensMat = c.mat(makeMat(0xffffff, 0.08, 0.1, { transparent: true, opacity: 0.065 }));
        const shoeMat = c.mat(makeMat(0x4b3d39, 0.45, 0.1));
        // Torso
        const torso = new Mesh(c.geo(new CapsuleGeometry(0.42, 0.36, 14, 24)), sweaterMat);
        torso.position.set(0, -0.28, 0);
        const collar = new Mesh(c.geo(new CylinderGeometry(0.26, 0.34, 0.16, 20)), shirtMat);
        collar.position.set(0, -0.02, 0.04);
        const bowLeft = new Mesh(c.geo(new ConeGeometry(0.085, 0.15, 12)), tieMat);
        bowLeft.position.set(-0.075, -0.1, 0.42);
        bowLeft.rotation.z = -Math.PI / 2;
        const bowRight = new Mesh(c.geo(new ConeGeometry(0.085, 0.15, 12)), tieMat);
        bowRight.position.set(0.075, -0.1, 0.42);
        bowRight.rotation.z = Math.PI / 2;
        const bowCenter = new Mesh(c.geo(new SphereGeometry(0.048, 12, 12)), tieMat);
        bowCenter.position.set(0, -0.1, 0.43);
        bodyGroup.add(torso, collar, bowLeft, bowRight, bowCenter);
        // Arms & feet
        for (const [pivot, dir] of [[leftArmPivot, -1], [rightArmPivot, 1]]) {
            const sleeve = new Mesh(armGeo, sweaterMat);
            sleeve.position.set(0, -0.18, 0);
            const hand = new Mesh(handGeo, skinMat);
            hand.position.set(0, -0.37, 0.03);
            pivot.add(sleeve, hand);
            pivot.rotation.z = dir * 0.18;
            const foot = new Mesh(footGeo, shoeMat);
            foot.position.set(dir * 0.22, -0.78, 0.08);
            foot.scale.set(0.95, 0.65, 1.3);
            bodyGroup.add(foot);
        }
        // Head & hair
        const headMesh = new Mesh(c.geo(new SphereGeometry(0.62, 28, 24)), skinMat);
        headMesh.scale.set(1.04, 0.96, 0.96);
        headPivot.add(headMesh);
        const hairCrown = new Mesh(c.geo(new SphereGeometry(0.655, 28, 22)), hairMat);
        hairCrown.position.set(0, 0.115, -0.175);
        hairCrown.scale.set(1.08, 1.02, 0.99);
        const hairBun = new Mesh(c.geo(new SphereGeometry(0.24, 20, 18)), hairMat);
        hairBun.position.set(0, 0.58, -0.26);
        const bangLeft = new Mesh(c.geo(new SphereGeometry(0.28, 18, 16)), hairMat);
        const bangRight = new Mesh(c.geo(new SphereGeometry(0.28, 18, 16)), hairMat);
        for (const [bang, dir] of [[bangLeft, -1], [bangRight, 1]]) {
            bang.position.set(0.24 * dir, 0.389, 0.41);
            bang.scale.set(1.12, 0.58, 0.55);
            bang.rotation.z = -0.27 * dir;
        }
        headPivot.add(hairCrown, hairBun, bangLeft, bangRight);
        // Round glasses
        const rimGeo = c.geo(new TorusGeometry(0.185, 0.022, 12, 26));
        const lensGeo = c.geo(new CylinderGeometry(0.175, 0.175, 0.015, 22));
        for (const x of [-0.23, 0.23]) {
            const rim = new Mesh(rimGeo, frameMat);
            rim.position.set(x, 0.03, 0.59);
            const lens = new Mesh(lensGeo, lensMat);
            lens.rotation.x = Math.PI / 2;
            lens.position.set(x, 0.03, 0.585);
            headPivot.add(rim, lens);
        }
        const bridge = new Mesh(c.geo(new BoxGeometry(0.11, 0.024, 0.024)), frameMat);
        bridge.position.set(0, 0.04, 0.59);
        headPivot.add(bridge);
        face = buildFaceFeatures(headPivot, c, { z: 0.6, eyeY: 0.03, eyeSep: 0.23, mouthY: -0.22, inkHex: 0x342925, blushHex: 0xec9a88 });
    }
    else if (character === 'otter') {
        const furMat = c.mat(makeMat(0xb57f54, 0.58, 0.02));
        const darkFurMat = c.mat(makeMat(0x8e5f3d, 0.6, 0.02));
        const creamMat = c.mat(makeMat(0xf5e2c6, 0.55, 0.02));
        const shellMat = c.mat(makeMat(0xf1b5a0, 0.38, 0.06));
        const torso = new Mesh(c.geo(new CapsuleGeometry(0.45, 0.34, 14, 24)), furMat);
        torso.position.set(0, -0.3, 0);
        const belly = new Mesh(c.geo(new SphereGeometry(0.35, 20, 18)), creamMat);
        belly.position.set(0, -0.32, 0.22);
        belly.scale.set(0.92, 1.12, 0.65);
        // Cute shell on belly
        const shell = new Mesh(c.geo(new SphereGeometry(0.18, 16, 14)), shellMat);
        shell.position.set(0, -0.3, 0.47);
        shell.scale.set(1.15, 0.92, 0.48);
        bodyGroup.add(torso, belly, shell);
        tailPivot = new Group();
        tailPivot.position.set(0, -0.58, -0.35);
        const tail = new Mesh(c.geo(new CapsuleGeometry(0.14, 0.42, 10, 16)), darkFurMat);
        tail.rotation.x = 1.15;
        tail.position.set(0, -0.05, -0.22);
        tailPivot.add(tail);
        bodyGroup.add(tailPivot);
        for (const [pivot, dir] of [[leftArmPivot, -1], [rightArmPivot, 1]]) {
            const arm = new Mesh(armGeo, darkFurMat);
            arm.position.set(0, -0.18, 0.04);
            pivot.add(arm);
            pivot.rotation.z = dir * 0.24;
            const foot = new Mesh(footGeo, darkFurMat);
            foot.position.set(dir * 0.24, -0.78, 0.1);
            foot.scale.set(1.05, 0.58, 1.35);
            bodyGroup.add(foot);
        }
        const headMesh = new Mesh(c.geo(new SphereGeometry(0.62, 28, 24)), furMat);
        headMesh.scale.set(1.1, 0.92, 0.95);
        const muzzle = new Mesh(c.geo(new SphereGeometry(0.46, 24, 20)), creamMat);
        muzzle.position.set(0, -0.08, 0.25);
        muzzle.scale.set(1.12, 0.85, 0.72);
        headPivot.add(headMesh, muzzle);
        // Round ears
        const earGeo = c.geo(new SphereGeometry(0.17, 16, 14));
        const innerEarGeo = c.geo(new SphereGeometry(0.095, 14, 12));
        for (const dir of [-1, 1]) {
            const ear = new Mesh(earGeo, darkFurMat);
            ear.position.set(dir * 0.54, 0.36, -0.04);
            const inner = new Mesh(innerEarGeo, creamMat);
            inner.position.set(dir * 0.54, 0.36, 0.06);
            headPivot.add(ear, inner);
        }
        // Whiskers
        const whiskerGeo = c.geo(new CylinderGeometry(0.012, 0.012, 0.26, 8));
        const whiskerMat = c.mat(makeMat(0x6f4d3b, 0.5, 0.05));
        for (const dir of [-1, 1]) {
            for (const dy of [-0.07, -0.16]) {
                const w = new Mesh(whiskerGeo, whiskerMat);
                w.rotation.z = Math.PI / 2 + dir * (dy < -0.1 ? -0.16 : 0.14);
                w.position.set(dir * 0.52, dy, 0.44);
                headPivot.add(w);
            }
        }
        face = buildFaceFeatures(headPivot, c, { z: 0.59, eyeY: 0.05, eyeSep: 0.24, mouthY: -0.22, inkHex: 0x3b2f29, blushHex: 0xdc9980, noseHex: 0x3f332c });
    }
    else if (character === 'fox') {
        const orangeMat = c.mat(makeMat(0xd98c4a, 0.54, 0.03));
        const deepOrangeMat = c.mat(makeMat(0xc37438, 0.56, 0.03));
        const creamMat = c.mat(makeMat(0xf8edd8, 0.52, 0.02));
        const earPinkMat = c.mat(makeMat(0xf1c2aa, 0.55, 0.02));
        const torso = new Mesh(c.geo(new CapsuleGeometry(0.41, 0.36, 14, 24)), orangeMat);
        torso.position.set(0, -0.28, 0);
        const chest = new Mesh(c.geo(new SphereGeometry(0.32, 20, 18)), creamMat);
        chest.position.set(0, -0.25, 0.22);
        chest.scale.set(0.88, 1.12, 0.65);
        bodyGroup.add(torso, chest);
        // Fluffy swaying tail
        tailPivot = new Group();
        tailPivot.position.set(0, -0.56, -0.32);
        const tailBase = new Mesh(c.geo(new CapsuleGeometry(0.19, 0.44, 12, 18)), deepOrangeMat);
        tailBase.position.set(0.16, 0.04, -0.24);
        tailBase.rotation.set(0.85, 0.3, -0.35);
        const tailTip = new Mesh(c.geo(new SphereGeometry(0.185, 16, 14)), creamMat);
        tailTip.position.set(0.28, 0.22, -0.44);
        tailPivot.add(tailBase, tailTip);
        bodyGroup.add(tailPivot);
        for (const [pivot, dir] of [[leftArmPivot, -1], [rightArmPivot, 1]]) {
            const arm = new Mesh(armGeo, deepOrangeMat);
            arm.position.set(0, -0.18, 0.02);
            const paw = new Mesh(handGeo, creamMat);
            paw.position.set(0, -0.36, 0.03);
            pivot.add(arm, paw);
            pivot.rotation.z = dir * 0.2;
            const foot = new Mesh(footGeo, deepOrangeMat);
            foot.position.set(dir * 0.22, -0.78, 0.08);
            foot.scale.set(0.95, 0.62, 1.3);
            bodyGroup.add(foot);
        }
        const headMesh = new Mesh(c.geo(new SphereGeometry(0.61, 28, 24)), orangeMat);
        headMesh.scale.set(1.08, 0.94, 0.96);
        const cheekMask = new Mesh(c.geo(new SphereGeometry(0.48, 24, 20)), creamMat);
        cheekMask.position.set(0, -0.12, 0.24);
        cheekMask.scale.set(1.16, 0.78, 0.72);
        headPivot.add(headMesh, cheekMask);
        // Pointy fox ears
        const earGeo = c.geo(new ConeGeometry(0.22, 0.56, 16));
        const innerGeo = c.geo(new ConeGeometry(0.13, 0.38, 14));
        for (const dir of [-1, 1]) {
            const ear = new Mesh(earGeo, orangeMat);
            ear.position.set(dir * 0.38, 0.58, -0.02);
            ear.rotation.z = -dir * 0.28;
            const inner = new Mesh(innerGeo, earPinkMat);
            inner.position.set(dir * 0.38, 0.55, 0.07);
            inner.rotation.z = -dir * 0.28;
            headPivot.add(ear, inner);
        }
        face = buildFaceFeatures(headPivot, c, { z: 0.59, eyeY: 0.03, eyeSep: 0.24, mouthY: -0.23, inkHex: 0x3e2f26, blushHex: 0xe9a38c, noseHex: 0x45352b });
    }
    else {
        // Space astronaut
        const suitMat = c.mat(makeMat(0xf2efe7, 0.38, 0.08));
        const trimMat = c.mat(makeMat(0x8893c4, 0.42, 0.22));
        const skinMat = c.mat(makeMat(0xfde1ca, 0.46, 0.02));
        const hairMat = c.mat(makeMat(0x4b4059, 0.55, 0.05));
        const visorBackMat = c.mat(makeMat(0x283552, 0.35, 0.15));
        const glassMat = c.mat(makeMat(0xdceeff, 0.08, 0.16, { transparent: true, opacity: 0.09 }));
        antennaTipMat = c.mat(makeMat(0xf4be49, 0.25, 0.15, { emissive: 0xf4be49, emissiveIntensity: 0.35 }));
        const torso = new Mesh(c.geo(new CapsuleGeometry(0.44, 0.36, 14, 24)), suitMat);
        torso.position.set(0, -0.28, 0);
        const chestPanel = new Mesh(c.geo(new BoxGeometry(0.42, 0.26, 0.12)), trimMat);
        chestPanel.position.set(0, -0.24, 0.42);
        const dotA = new Mesh(c.geo(new SphereGeometry(0.045, 10, 10)), c.mat(makeMat(0xf5cf72, 0.3, 0.1, { emissive: 0xf5cf72, emissiveIntensity: 0.3 })));
        dotA.position.set(-0.09, -0.24, 0.49);
        const dotB = new Mesh(c.geo(new SphereGeometry(0.045, 10, 10)), c.mat(makeMat(0xe57c63, 0.3, 0.1, { emissive: 0xe57c63, emissiveIntensity: 0.3 })));
        dotB.position.set(0.09, -0.24, 0.49);
        const pack = new Mesh(c.geo(new BoxGeometry(0.56, 0.52, 0.26)), trimMat);
        pack.position.set(0, -0.24, -0.44);
        bodyGroup.add(torso, chestPanel, dotA, dotB, pack);
        for (const [pivot, dir] of [[leftArmPivot, -1], [rightArmPivot, 1]]) {
            const arm = new Mesh(armGeo, suitMat);
            arm.position.set(0, -0.18, 0.02);
            const glove = new Mesh(handGeo, trimMat);
            glove.position.set(0, -0.37, 0.03);
            pivot.add(arm, glove);
            pivot.rotation.z = dir * 0.2;
            const boot = new Mesh(footGeo, trimMat);
            boot.position.set(dir * 0.23, -0.78, 0.08);
            boot.scale.set(1.02, 0.68, 1.32);
            bodyGroup.add(boot);
        }
        // Helmet shell + interior dark back + visible inner face + glossy transparent glass dome
        const helmetShell = new Mesh(c.geo(new SphereGeometry(0.68, 28, 24)), suitMat);
        helmetShell.position.set(0, 0.02, -0.06);
        helmetShell.scale.z = 0.68;
        const visorRim = new Mesh(c.geo(new TorusGeometry(0.51, 0.055, 14, 32)), trimMat);
        visorRim.position.set(0, 0.01, 0.36);
        const visorBack = new Mesh(c.geo(new SphereGeometry(0.52, 24, 20)), visorBackMat);
        visorBack.position.set(0, 0.01, 0.02);
        const innerHead = new Mesh(c.geo(new SphereGeometry(0.45, 24, 20)), skinMat);
        innerHead.position.set(0, -0.02, 0.225);
        const innerHair = new Mesh(c.geo(new SphereGeometry(0.47, 22, 18)), hairMat);
        innerHair.position.set(0, 0.23, 0.22);
        innerHair.scale.set(0.85, 0.43, 0.73);
        const glassDome = new Mesh(c.geo(new SphereGeometry(0.55, 28, 22)), glassMat);
        glassDome.position.set(0, 0.01, 0.24);
        glassDome.renderOrder = 2;
        // Antenna
        const rod = new Mesh(c.geo(new CylinderGeometry(0.025, 0.032, 0.28, 10)), trimMat);
        rod.position.set(0, 0.78, -0.04);
        const tip = new Mesh(c.geo(new SphereGeometry(0.085, 14, 14)), antennaTipMat);
        tip.position.set(0, 0.94, -0.04);
        headPivot.add(helmetShell, visorRim, visorBack, innerHead, innerHair, glassDome, rod, tip);
        face = buildFaceFeatures(headPivot, c, { z: 0.66, eyeY: 0.01, eyeSep: 0.18, mouthY: -0.18, inkHex: 0x2e2636, blushHex: 0xeb9b8a });
    }
    // 3D mood props (floating thinking bubbles, listening pulse rings, celebration stars)
    const thinkingGroup = new Group();
    const bubbleMat = c.mat(makeMat(0x7ca7e8, 0.25, 0.1, { transparent: true, opacity: 0.85, emissive: 0x5c8ad6, emissiveIntensity: 0.22 }));
    const b1 = new Mesh(c.geo(new SphereGeometry(0.065, 12, 12)), bubbleMat);
    b1.position.set(0.68, 0.72, 0.25);
    const b2 = new Mesh(c.geo(new SphereGeometry(0.095, 14, 14)), bubbleMat);
    b2.position.set(0.84, 0.92, 0.18);
    const b3 = new Mesh(c.geo(new SphereGeometry(0.13, 16, 16)), bubbleMat);
    b3.position.set(1.02, 1.14, 0.12);
    thinkingGroup.add(b1, b2, b3);
    thinkingGroup.visible = false;
    root.add(thinkingGroup);
    const listeningGroup = new Group();
    const ringMat = c.mat(makeMat(0x5da4e8, 0.3, 0.1, { transparent: true, opacity: 0.7, emissive: 0x4c95e0, emissiveIntensity: 0.28 }));
    const waveRing1 = new Mesh(c.geo(new TorusGeometry(0.24, 0.022, 10, 24)), ringMat);
    waveRing1.position.set(0.84, 0.42, 0.15);
    waveRing1.rotation.y = Math.PI / 2;
    const waveRing2 = new Mesh(c.geo(new TorusGeometry(0.36, 0.018, 10, 24)), ringMat);
    waveRing2.position.set(0.95, 0.42, 0.15);
    waveRing2.rotation.y = Math.PI / 2;
    listeningGroup.add(waveRing1, waveRing2);
    listeningGroup.visible = false;
    root.add(listeningGroup);
    const starGroup = new Group();
    const starGeo = c.geo(new OctahedronGeometry(0.1, 0));
    const starMatGold = c.mat(makeMat(0xf5c44c, 0.25, 0.3, { emissive: 0xf5b832, emissiveIntensity: 0.45 }));
    const starMatMint = c.mat(makeMat(0x6cc5a1, 0.3, 0.2, { emissive: 0x5ab892, emissiveIntensity: 0.35 }));
    const starA = new Mesh(starGeo, starMatGold);
    starA.position.set(0.88, 0.85, 0.22);
    const starB = new Mesh(starGeo, starMatMint);
    starB.position.set(-0.84, 0.72, 0.28);
    starB.scale.setScalar(0.75);
    const starC = new Mesh(starGeo, starMatGold);
    starC.position.set(0.76, -0.05, 0.45);
    starC.scale.setScalar(0.62);
    starGroup.add(starA, starB, starC);
    starGroup.visible = false;
    root.add(starGroup);
    let smoothHeadY = 0;
    let smoothHeadX = 0;
    let smoothMouth = 0;
    const handle = {
        scene,
        camera,
        update(time, dt, state) {
            const motion = state.reducedMotion ? 0 : 1;
            const factor = Math.min(1, dt * 10);
            // Smooth audio-driven mouth openness
            smoothMouth += (Math.max(0, Math.min(1, state.mouthOpen)) - smoothMouth) * Math.min(1, dt * 18);
            const mouthActive = smoothMouth > 0.12;
            face.mouthOpen.visible = mouthActive;
            face.mouthClosed.visible = !mouthActive;
            if (mouthActive) {
                face.mouthOpen.scale.set(0.82 + smoothMouth * 0.38, 0.38 + smoothMouth * 0.92, 1);
            }
            // Natural blinking + celebrating crescent eyes
            const celebrating = state.mood === 'celebrating';
            face.happyEyes.visible = celebrating;
            face.leftEye.visible = !celebrating;
            face.rightEye.visible = !celebrating;
            if (!celebrating) {
                const cycle = time % 4.4;
                const blink = motion && cycle > 4.22 ? 0.12 : 1;
                face.leftEye.scale.y = blink;
                face.rightEye.scale.y = blink;
            }
            // Subtle breathing, jump or sway
            let targetY = motion ? Math.sin(time * 2.2) * 0.032 : 0;
            let targetHeadY = motion * state.pointerX * 0.22;
            let targetHeadX = -motion * state.pointerY * 0.12;
            let targetHeadZ = motion ? Math.sin(time * 1.1) * 0.03 : 0;
            let targetLeftArmZ = -0.2;
            let targetLeftArmX = 0;
            let targetRightArmZ = 0.2;
            let targetRightArmX = 0;
            if (state.mood === 'thinking') {
                targetHeadX -= 0.1;
                targetHeadZ = 0.12;
                targetRightArmZ = 0.85;
                targetRightArmX = -0.75;
            }
            else if (state.mood === 'listening') {
                targetHeadY -= 0.14;
                targetHeadZ = -0.1;
                targetHeadX += 0.08;
            }
            else if (state.mood === 'speaking' || state.speaking) {
                const gesture = motion ? Math.sin(time * 6.5) : 0;
                targetHeadX += motion ? Math.sin(time * 5.2) * 0.045 : 0;
                targetLeftArmZ = -0.35 - Math.abs(gesture) * 0.28;
                targetRightArmZ = 0.35 + Math.abs(gesture) * 0.32;
                targetRightArmX = -0.28 - gesture * 0.14;
            }
            else if (state.mood === 'celebrating' || state.mood === 'encouraging') {
                targetY = motion ? Math.abs(Math.sin(time * 5.6)) * 0.055 : 0;
                const wave = motion ? Math.sin(time * 9.5) * 0.24 : 0;
                targetLeftArmZ = celebrating ? -1.85 + wave : -0.22;
                targetRightArmZ = character === 'teacher' ? 1.7 - wave : 1.95 - wave;
                if (character === 'fox')
                    targetHeadZ = 0.1;
                if (character === 'otter')
                    targetHeadX += motion * Math.sin(time * 6) * 0.08;
            }
            smoothHeadY += (targetHeadY - smoothHeadY) * factor;
            smoothHeadX += (targetHeadX - smoothHeadX) * factor;
            characterGroup.position.y += (targetY - characterGroup.position.y) * factor;
            headPivot.rotation.set(smoothHeadX, smoothHeadY, targetHeadZ);
            leftArmPivot.rotation.z += (targetLeftArmZ - leftArmPivot.rotation.z) * factor;
            leftArmPivot.rotation.x += (targetLeftArmX - leftArmPivot.rotation.x) * factor;
            rightArmPivot.rotation.z += (targetRightArmZ - rightArmPivot.rotation.z) * factor;
            rightArmPivot.rotation.x += (targetRightArmX - rightArmPivot.rotation.x) * factor;
            if (tailPivot && motion)
                tailPivot.rotation.y = Math.sin(time * 3.4) * 0.28;
            if (antennaTipMat)
                antennaTipMat.emissiveIntensity = state.mood === 'thinking' || state.speaking ? 0.55 + Math.sin(time * 8) * 0.35 : 0.25;
            // Mood 3D props
            thinkingGroup.visible = state.mood === 'thinking';
            if (thinkingGroup.visible && motion)
                thinkingGroup.position.y = Math.sin(time * 3) * 0.05;
            listeningGroup.visible = state.mood === 'listening';
            if (listeningGroup.visible && motion) {
                const s = 0.92 + Math.sin(time * 5.2) * 0.12;
                waveRing1.scale.setScalar(s);
                waveRing2.scale.setScalar(1.06 - Math.sin(time * 5.2) * 0.12);
            }
            starGroup.visible = celebrating;
            if (starGroup.visible && motion) {
                starGroup.rotation.y = time * 1.4;
                starA.rotation.x = time * 2.2;
                starB.rotation.z = -time * 2;
            }
        },
        dispose() {
            c.dispose();
        },
    };
    return { handle, characterGroup };
}
/**
 * Build a complete Three.js scene and animated 3D figurine for one companion persona.
 * @param character - Selected companion persona.
 * @returns Scene, camera, per-frame updater and resource disposer.
 */
export function createCompanionRig(character) {
    return buildCompanionRig(character, createResourceCollector()).handle;
}
/**
 * Build a companion figurine group for embedding in the reward diorama.
 * @param character - Selected companion persona to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A root group positioned with its feet at the origin and an idle/celebration updater.
 */
export function createCompanionCharacterGroup(character, collector) {
    const { handle, characterGroup } = buildCompanionRig(character, collector);
    characterGroup.removeFromParent();
    const group = new Group();
    group.name = `companion-character-${character}`;
    const feet = new Group();
    // The figurine's feet sit near y = -0.86 in its local space; lift it so the group origin is at the feet.
    feet.position.y = 0.86;
    feet.add(characterGroup);
    group.add(feet);
    return {
        group,
        update(timeSeconds, dt, state = {}) {
            const mood = state.celebrating === true || state.mood === 'celebrating' ? 'celebrating' : state.mood ?? 'idle';
            handle.update(timeSeconds, dt, {
                mood,
                mouthOpen: 0,
                speaking: false,
                pointerX: 0,
                pointerY: 0,
                reducedMotion: state.reducedMotion ?? false,
            });
        },
    };
}
//# sourceMappingURL=avatar-3d-rig.js.map