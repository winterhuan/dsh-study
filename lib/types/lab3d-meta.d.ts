/** Validated client-facing metadata for the Study 3D lab. */
import { z } from 'zod';
/** Engine selector and public tool identity for the 3D lab. */
export declare const LAB3D_TOOL_NAME = "study_3d_lab";
/** A square face in a cube-net exercise. */
export declare const cubeNetCellSchema: z.ZodObject<{
    id: z.ZodString;
    row: z.ZodNumber;
    col: z.ZodNumber;
    label: z.ZodOptional<z.ZodString>;
    color: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Cube-net reference shape and optional challenge definition. */
export declare const cubeNetSpecSchema: z.ZodObject<{
    engine: z.ZodLiteral<"cube-net">;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    cells: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        row: z.ZodNumber;
        col: z.ZodNumber;
        label: z.ZodOptional<z.ZodString>;
        color: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    baseCellId: z.ZodString;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"opposite-face">;
        targetCellId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"complete-net">;
    }, z.core.$strict>], "kind">>;
}, z.core.$strict>;
/** Voxel challenge constraints and generated target projections. */
export declare const voxelViewsChallengeSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"build-from-views">;
    exactCount: z.ZodOptional<z.ZodNumber>;
    maxCount: z.ZodOptional<z.ZodNumber>;
    requireGravity: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"draw-projection">;
    view: z.ZodEnum<{
        left: "left";
        top: "top";
        front: "front";
    }>;
}, z.core.$strict>], "kind">;
/** Voxel reference shape and optional challenge definition. */
export declare const voxelViewsSpecSchema: z.ZodObject<{
    engine: z.ZodLiteral<"voxel-views">;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    gridSize: z.ZodNumber;
    voxels: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
    requireGravity: z.ZodDefault<z.ZodBoolean>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"build-from-views">;
        exactCount: z.ZodOptional<z.ZodNumber>;
        maxCount: z.ZodOptional<z.ZodNumber>;
        requireGravity: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"draw-projection">;
        view: z.ZodEnum<{
            left: "left";
            top: "top";
            front: "front";
        }>;
    }, z.core.$strict>], "kind">>;
}, z.core.$strict>;
/** Authored balance exercise; the Host validates its reference equation before publication. */
export declare const balanceScaleSpecSchema: z.ZodObject<{
    unknown: z.ZodOptional<z.ZodObject<{
        value: z.ZodNumber;
        side: z.ZodEnum<{
            left: "left";
            right: "right";
        }>;
        count: z.ZodNumber;
        symbol: z.ZodDefault<z.ZodString>;
    }, z.core.$strict>>;
    leftWeights: z.ZodArray<z.ZodNumber>;
    rightWeights: z.ZodArray<z.ZodNumber>;
    availableWeights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"balance-weights">;
        targetSide: z.ZodEnum<{
            left: "left";
            right: "right";
        }>;
        exactCount: z.ZodOptional<z.ZodNumber>;
        maxCount: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"solve-unknown">;
    }, z.core.$strict>], "kind">>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"balance-scale">;
}, z.core.$strict>;
/** Volume measurements with variant-specific dimensions, bounds and challenge pairing. */
export declare const volumeContainerSpecSchema: z.ZodObject<{
    variant: z.ZodEnum<{
        "fill-box": "fill-box";
        "cone-cylinder": "cone-cylinder";
    }>;
    dimensions: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
    prefilledCount: z.ZodOptional<z.ZodNumber>;
    unitLabel: z.ZodOptional<z.ZodString>;
    radius: z.ZodOptional<z.ZodNumber>;
    height: z.ZodOptional<z.ZodNumber>;
    cylinderVolume: z.ZodOptional<z.ZodNumber>;
    initialPours: z.ZodOptional<z.ZodNumber>;
    challenge: z.ZodOptional<z.ZodObject<{
        kind: z.ZodEnum<{
            "box-total-volume": "box-total-volume";
            "box-remaining-blocks": "box-remaining-blocks";
            "cone-pours-to-fill": "cone-pours-to-fill";
            "cone-volume": "cone-volume";
        }>;
    }, z.core.$strict>>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"volume-container">;
}, z.core.$strict>;
/** Authored scene with unique slots and Host-only treasure or ordered imagery references. */
export declare const sceneDioramaSpecSchema: z.ZodObject<{
    scene: z.ZodEnum<{
        room: "room";
        park: "park";
        shop: "shop";
        "poem-landscape": "poem-landscape";
    }>;
    props: z.ZodArray<z.ZodObject<{
        slot: z.ZodNumber;
        speakText: z.ZodOptional<z.ZodString>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            zh: "zh";
            en: "en";
        }>>;
        id: z.ZodString;
        shape: z.ZodEnum<{
            book: "book";
            table: "table";
            clock: "clock";
            lamp: "lamp";
            chair: "chair";
            apple: "apple";
            cup: "cup";
            backpack: "backpack";
            tree: "tree";
            bench: "bench";
            bird: "bird";
            flower: "flower";
            cat: "cat";
            ball: "ball";
            moon: "moon";
            boat: "boat";
            mountain: "mountain";
            lantern: "lantern";
            pavilion: "pavilion";
            bridge: "bridge";
        }>;
        label: z.ZodString;
    }, z.core.$strict>>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        targetPropId: z.ZodString;
        speakText: z.ZodOptional<z.ZodString>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            zh: "zh";
            en: "en";
        }>>;
        kind: z.ZodLiteral<"find-item">;
        prompt: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"light-imagery">;
        clues: z.ZodArray<z.ZodString>;
        targetOrder: z.ZodArray<z.ZodString>;
    }, z.core.$strict>], "kind">>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"scene-diorama">;
}, z.core.$strict>;
/** Complete model-authored 3D lab specification. */
export declare const study3dLabSpecSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    engine: z.ZodLiteral<"cube-net">;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    cells: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        row: z.ZodNumber;
        col: z.ZodNumber;
        label: z.ZodOptional<z.ZodString>;
        color: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    baseCellId: z.ZodString;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"opposite-face">;
        targetCellId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"complete-net">;
    }, z.core.$strict>], "kind">>;
}, z.core.$strict>, z.ZodObject<{
    engine: z.ZodLiteral<"voxel-views">;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    gridSize: z.ZodNumber;
    voxels: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
    requireGravity: z.ZodDefault<z.ZodBoolean>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"build-from-views">;
        exactCount: z.ZodOptional<z.ZodNumber>;
        maxCount: z.ZodOptional<z.ZodNumber>;
        requireGravity: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"draw-projection">;
        view: z.ZodEnum<{
            left: "left";
            top: "top";
            front: "front";
        }>;
    }, z.core.$strict>], "kind">>;
}, z.core.$strict>, z.ZodObject<{
    unknown: z.ZodOptional<z.ZodObject<{
        value: z.ZodNumber;
        side: z.ZodEnum<{
            left: "left";
            right: "right";
        }>;
        count: z.ZodNumber;
        symbol: z.ZodDefault<z.ZodString>;
    }, z.core.$strict>>;
    leftWeights: z.ZodArray<z.ZodNumber>;
    rightWeights: z.ZodArray<z.ZodNumber>;
    availableWeights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"balance-weights">;
        targetSide: z.ZodEnum<{
            left: "left";
            right: "right";
        }>;
        exactCount: z.ZodOptional<z.ZodNumber>;
        maxCount: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"solve-unknown">;
    }, z.core.$strict>], "kind">>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"balance-scale">;
}, z.core.$strict>, z.ZodObject<{
    variant: z.ZodEnum<{
        "fill-box": "fill-box";
        "cone-cylinder": "cone-cylinder";
    }>;
    dimensions: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
    prefilledCount: z.ZodOptional<z.ZodNumber>;
    unitLabel: z.ZodOptional<z.ZodString>;
    radius: z.ZodOptional<z.ZodNumber>;
    height: z.ZodOptional<z.ZodNumber>;
    cylinderVolume: z.ZodOptional<z.ZodNumber>;
    initialPours: z.ZodOptional<z.ZodNumber>;
    challenge: z.ZodOptional<z.ZodObject<{
        kind: z.ZodEnum<{
            "box-total-volume": "box-total-volume";
            "box-remaining-blocks": "box-remaining-blocks";
            "cone-pours-to-fill": "cone-pours-to-fill";
            "cone-volume": "cone-volume";
        }>;
    }, z.core.$strict>>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"volume-container">;
}, z.core.$strict>, z.ZodObject<{
    scene: z.ZodEnum<{
        room: "room";
        park: "park";
        shop: "shop";
        "poem-landscape": "poem-landscape";
    }>;
    props: z.ZodArray<z.ZodObject<{
        slot: z.ZodNumber;
        speakText: z.ZodOptional<z.ZodString>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            zh: "zh";
            en: "en";
        }>>;
        id: z.ZodString;
        shape: z.ZodEnum<{
            book: "book";
            table: "table";
            clock: "clock";
            lamp: "lamp";
            chair: "chair";
            apple: "apple";
            cup: "cup";
            backpack: "backpack";
            tree: "tree";
            bench: "bench";
            bird: "bird";
            flower: "flower";
            cat: "cat";
            ball: "ball";
            moon: "moon";
            boat: "boat";
            mountain: "mountain";
            lantern: "lantern";
            pavilion: "pavilion";
            bridge: "bridge";
        }>;
        label: z.ZodString;
    }, z.core.$strict>>;
    challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        targetPropId: z.ZodString;
        speakText: z.ZodOptional<z.ZodString>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            zh: "zh";
            en: "en";
        }>>;
        kind: z.ZodLiteral<"find-item">;
        prompt: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"light-imagery">;
        clues: z.ZodArray<z.ZodString>;
        targetOrder: z.ZodArray<z.ZodString>;
    }, z.core.$strict>], "kind">>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    engine: z.ZodLiteral<"scene-diorama">;
}, z.core.$strict>], "engine">;
/** Host-validated learner submission to one supported 3D challenge. */
export declare const lab3dSubmissionSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"opposite-face">;
    selectedCellId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"complete-net">;
    row: z.ZodNumber;
    col: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"build-from-views">;
    voxels: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"draw-projection">;
    grid: z.ZodArray<z.ZodArray<z.ZodBoolean>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"balance-weights">;
    addedWeights: z.ZodArray<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"solve-unknown">;
    value: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"volume-answer">;
    value: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"scene-pick">;
    propId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"scene-sequence">;
    propIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>], "kind">;
/** Validated persisted metadata exposed to the 3D client. */
export declare const study3dLabMetaSchema: z.ZodObject<{
    kind: z.ZodLiteral<"study-3d-lab">;
    title: z.ZodString;
    mode: z.ZodEnum<{
        challenge: "challenge";
        demo: "demo";
    }>;
    spec: z.ZodDiscriminatedUnion<[z.ZodObject<{
        engine: z.ZodLiteral<"cube-net">;
        targetId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        cells: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            row: z.ZodNumber;
            col: z.ZodNumber;
            label: z.ZodOptional<z.ZodString>;
            color: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        baseCellId: z.ZodString;
        challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"opposite-face">;
            targetCellId: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"complete-net">;
        }, z.core.$strict>], "kind">>;
    }, z.core.$strict>, z.ZodObject<{
        engine: z.ZodLiteral<"voxel-views">;
        targetId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        gridSize: z.ZodNumber;
        voxels: z.ZodOptional<z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>>;
        requireGravity: z.ZodBoolean;
        challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"build-from-views">;
            targetViews: z.ZodObject<{
                front: z.ZodArray<z.ZodArray<z.ZodBoolean>>;
                left: z.ZodArray<z.ZodArray<z.ZodBoolean>>;
                top: z.ZodArray<z.ZodArray<z.ZodBoolean>>;
            }, z.core.$strict>;
            exactCount: z.ZodOptional<z.ZodNumber>;
            maxCount: z.ZodOptional<z.ZodNumber>;
            requireGravity: z.ZodBoolean;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"draw-projection">;
            view: z.ZodEnum<{
                left: "left";
                top: "top";
                front: "front";
            }>;
            target: z.ZodArray<z.ZodArray<z.ZodBoolean>>;
        }, z.core.$strict>], "kind">>;
    }, z.core.$strict>, z.ZodObject<{
        unknown: z.ZodOptional<z.ZodObject<{
            value: z.ZodOptional<z.ZodNumber>;
            side: z.ZodEnum<{
                left: "left";
                right: "right";
            }>;
            count: z.ZodNumber;
            symbol: z.ZodDefault<z.ZodString>;
        }, z.core.$strict>>;
        leftWeights: z.ZodArray<z.ZodNumber>;
        rightWeights: z.ZodArray<z.ZodNumber>;
        availableWeights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"balance-weights">;
            targetSide: z.ZodEnum<{
                left: "left";
                right: "right";
            }>;
            exactCount: z.ZodOptional<z.ZodNumber>;
            maxCount: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"solve-unknown">;
        }, z.core.$strict>], "kind">>;
        targetId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        engine: z.ZodLiteral<"balance-scale">;
    }, z.core.$strict>, z.ZodObject<{
        variant: z.ZodEnum<{
            "fill-box": "fill-box";
            "cone-cylinder": "cone-cylinder";
        }>;
        dimensions: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
        prefilledCount: z.ZodOptional<z.ZodNumber>;
        unitLabel: z.ZodOptional<z.ZodString>;
        radius: z.ZodOptional<z.ZodNumber>;
        height: z.ZodOptional<z.ZodNumber>;
        cylinderVolume: z.ZodOptional<z.ZodNumber>;
        initialPours: z.ZodOptional<z.ZodNumber>;
        challenge: z.ZodOptional<z.ZodObject<{
            kind: z.ZodEnum<{
                "box-total-volume": "box-total-volume";
                "box-remaining-blocks": "box-remaining-blocks";
                "cone-pours-to-fill": "cone-pours-to-fill";
                "cone-volume": "cone-volume";
            }>;
        }, z.core.$strict>>;
        targetId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        engine: z.ZodLiteral<"volume-container">;
    }, z.core.$strict>, z.ZodObject<{
        conceptId: z.ZodOptional<z.ZodString>;
        targetId: z.ZodOptional<z.ZodString>;
        engine: z.ZodLiteral<"scene-diorama">;
        props: z.ZodArray<z.ZodObject<{
            slot: z.ZodNumber;
            speakText: z.ZodOptional<z.ZodString>;
            speakLanguage: z.ZodOptional<z.ZodEnum<{
                zh: "zh";
                en: "en";
            }>>;
            id: z.ZodString;
            shape: z.ZodEnum<{
                book: "book";
                table: "table";
                clock: "clock";
                lamp: "lamp";
                chair: "chair";
                apple: "apple";
                cup: "cup";
                backpack: "backpack";
                tree: "tree";
                bench: "bench";
                bird: "bird";
                flower: "flower";
                cat: "cat";
                ball: "ball";
                moon: "moon";
                boat: "boat";
                mountain: "mountain";
                lantern: "lantern";
                pavilion: "pavilion";
                bridge: "bridge";
            }>;
            label: z.ZodString;
        }, z.core.$strict>>;
        scene: z.ZodEnum<{
            room: "room";
            park: "park";
            shop: "shop";
            "poem-landscape": "poem-landscape";
        }>;
        challenge: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            speakText: z.ZodOptional<z.ZodString>;
            speakLanguage: z.ZodOptional<z.ZodEnum<{
                zh: "zh";
                en: "en";
            }>>;
            kind: z.ZodLiteral<"find-item">;
            prompt: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"light-imagery">;
            clues: z.ZodArray<z.ZodString>;
        }, z.core.$strict>], "kind">>;
    }, z.core.$strict>], "engine">;
}, z.core.$strict>;
/** Parsed public 3D lab metadata. */
export type Study3dLabMeta = z.infer<typeof study3dLabMetaSchema>;
/** Extract validated 3D lab metadata from a persisted tool result. */
export declare function study3dLabMetaFrom(meta: unknown): Study3dLabMeta | undefined;
/**
 * Build public challenge data without hidden scene solutions, reference voxels or equation values.
 * @param input - Validated model-authored exercise.
 * @param mode - Demonstration or challenge presentation.
 * @returns Public metadata suitable for persistence and client rendering.
 */
export declare function publicLab3dSpec(input: z.input<typeof study3dLabSpecSchema>, mode: 'demo' | 'challenge'): Study3dLabMeta['spec'];
//# sourceMappingURL=lab3d-meta.d.ts.map