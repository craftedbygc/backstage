/**
 * JSON Schema for the on-disk project state (`OnDiskState` in
 * `backstage/core/src/projects/store/storeTypes.ts` and `SheetState_Historic`
 * in `store/types/SheetState_Historic.ts`).
 *
 * Hand-written; `stateSchema.test.ts` keeps its property lists in step with
 * those types. Shipped as `@unseenco/backstage/schema/project-state.json`.
 */

type Schema = Record<string, unknown>

const nonEmptyString: Schema = {type: 'string', minLength: 1}

/** `SerializableMap`: prop values by prop name (nested for compound props). */
const serializableMap: Schema = {
  type: 'object',
  description:
    'Prop values by prop name. Compound props nest; values are numbers, strings, booleans, objects (e.g. rgba) or null.',
}

const staticOverrides: Schema = {
  type: 'object',
  required: ['byObject'],
  properties: {
    byObject: {
      type: 'object',
      description:
        'Static (non-sequenced) prop values by object key. Safe to hand-edit.',
      additionalProperties: serializableMap,
    },
  },
  additionalProperties: false,
}

const keyframeEase: Schema = {
  description:
    'Eases the tween to the next keyframe instead of the handles: a spring or a bounce.',
  discriminator: 'type',
  oneOf: [
    {
      type: 'object',
      required: ['type', 'bounce'],
      properties: {
        type: {const: 'spring'},
        bounce: {type: 'number', minimum: 0, maximum: 0.95},
      },
      additionalProperties: false,
    },
    {
      type: 'object',
      required: ['type', 'count', 'height'],
      properties: {
        type: {const: 'bounce'},
        count: {type: 'integer', minimum: 1, maximum: 8},
        height: {type: 'number', exclusiveMinimum: 0, maximum: 0.95},
      },
      additionalProperties: false,
    },
  ],
}

const keyframe: Schema = {
  type: 'object',
  required: ['id', 'value', 'position', 'handles', 'connectedRight'],
  properties: {
    id: nonEmptyString,
    value: {
      description:
        'The raw value: number, string, boolean or object (e.g. rgba).',
    },
    position: {type: 'number'},
    handles: {
      type: 'array',
      description:
        '[leftX, leftY, rightX, rightY]. The x handles are within 0–1.',
      items: {type: 'number'},
      minItems: 4,
      maxItems: 4,
    },
    connectedRight: {type: 'boolean'},
    type: {enum: ['bezier', 'hold']},
    ease: keyframeEase,
    tweenLabel: {type: 'string'},
  },
  additionalProperties: false,
}

const gsapTimelineChildClip: Schema = {
  type: 'object',
  required: ['childId', 'label', 'localStart', 'localDuration'],
  properties: {
    childId: {type: 'string'},
    label: {type: 'string'},
    localStart: {type: 'number'},
    localDuration: {type: 'number'},
  },
  additionalProperties: false,
}

const basicKeyframedTrack: Schema = {
  type: 'object',
  required: ['type', 'keyframes'],
  properties: {
    type: {const: 'BasicKeyframedTrack'},
    __debugName: {type: 'string'},
    keyframes: {type: 'array', items: keyframe},
  },
  additionalProperties: false,
}

const gsapClipTrack: Schema = {
  type: 'object',
  required: ['type', 'gsapAnimationId', 'start', 'duration'],
  properties: {
    type: {const: 'GsapClipTrack'},
    __debugName: {type: 'string'},
    gsapAnimationId: {type: 'string'},
    library: {
      enum: ['animejs'],
      description: 'Absent means GSAP.',
    },
    start: {type: 'number'},
    duration: {type: 'number', exclusiveMinimum: 0},
    timelineChildren: {type: 'array', items: gsapTimelineChildClip},
    timelineSpan: {type: 'number'},
    cycleDuration: {
      type: 'number',
      exclusiveMinimum: 0,
      description:
        'For an animation that loops forever: the length of one cycle, repeated over the clip. Absent stretches the animation over the clip.',
    },
    ease: {
      type: 'array',
      description:
        'Eases the whole clip: a CSS cubic bezier [x1, y1, x2, y2] with every value within 0–1. Absent means linear.',
      items: {type: 'number', minimum: 0, maximum: 1},
      minItems: 4,
      maxItems: 4,
    },
    baselineTiming: {
      type: 'object',
      required: ['duration'],
      properties: {
        duration: {type: 'number'},
        timelineSpan: {type: 'number'},
        cycleDuration: {type: 'number', exclusiveMinimum: 0},
        timelineChildren: {type: 'array', items: gsapTimelineChildClip},
      },
      additionalProperties: false,
    },
  },
  additionalProperties: false,
}

const sequenceClipTrack: Schema = {
  type: 'object',
  required: ['type', 'source', 'start', 'duration'],
  properties: {
    type: {const: 'SequenceClipTrack'},
    __debugName: {type: 'string'},
    source: {
      type: 'object',
      description:
        'The object whose keyframes, or path, the clip plays. It may be missing from the state: the clip then does nothing.',
      required: ['sheetId', 'objectKey'],
      properties: {
        sheetId: nonEmptyString,
        objectKey: nonEmptyString,
        variant: {...nonEmptyString, description: 'Absent means default.'},
        pathProp: {
          ...nonEmptyString,
          description:
            'The encoded prop path (JSON array string) of the path (`types.path`) that the clip moves its object along. Absent means the clip plays keyframes.',
        },
      },
      additionalProperties: false,
    },
    start: {type: 'number'},
    duration: {type: 'number', exclusiveMinimum: 0},
    sourceStart: {
      type: 'number',
      description:
        "Start of the trim, in the source sequence's units, or from 0 to 1 for a path.",
    },
    sourceEnd: {
      type: 'number',
      description:
        "End of the trim, in the source sequence's units, or from 0 to 1 for a path. Absent means the source's last keyframe, or 1.",
    },
    cycleDuration: {
      type: 'number',
      exclusiveMinimum: 0,
      description:
        'The length of one cycle, repeated over the clip. Absent stretches the source over the clip.',
    },
    mode: {
      enum: ['replace', 'add'],
      description: 'Absent means replace.',
    },
  },
  additionalProperties: false,
}

const objectTracks: Schema = {
  type: 'object',
  required: ['trackIdByPropPath', 'trackData'],
  properties: {
    trackIdByPropPath: {
      type: 'object',
      description: 'Encoded prop path (JSON array string) → track id.',
      additionalProperties: {type: 'string'},
    },
    unsequencedPropPaths: {type: 'array', items: {type: 'string'}},
    trackData: {
      type: 'object',
      description: 'Track id → track. Never hand-edit.',
      additionalProperties: {
        discriminator: 'type',
        oneOf: [basicKeyframedTrack, gsapClipTrack, sequenceClipTrack],
      },
    },
  },
  additionalProperties: false,
}

const positionalSequence: Schema = {
  type: 'object',
  required: ['type', 'length', 'subUnitsPerUnit', 'tracksByObject'],
  properties: {
    type: {const: 'PositionalSequence'},
    length: {type: 'number', minimum: 0},
    subUnitsPerUnit: {type: 'number', exclusiveMinimum: 0},
    tracksByObject: {type: 'object', additionalProperties: objectTracks},
  },
  additionalProperties: false,
}

const sheetStateSchema: Schema = {
  type: 'object',
  required: ['staticOverrides'],
  properties: {
    staticOverrides,
    staticOverridesByVariant: {
      type: 'object',
      description:
        'Variant id → static overrides that differ from the default variant.',
      additionalProperties: staticOverrides,
    },
    sequence: {
      ...positionalSequence,
      description:
        'Deprecated: states saved before sequence variants. Use sequencesById.',
    },
    sequencesById: {
      type: 'object',
      description: 'Variant id → sequence. Never hand-edit.',
      additionalProperties: positionalSequence,
    },
    variantObjectOverrides: {
      type: 'object',
      additionalProperties: {type: 'array', items: {type: 'string'}},
    },
    createdObjects: {
      type: 'object',
      description:
        'Objects made in Studio, by object key. The code makes each one with the sheet.factory() it names.',
      additionalProperties: {
        type: 'object',
        required: ['factory'],
        properties: {factory: nonEmptyString},
        additionalProperties: false,
      },
    },
  },
  additionalProperties: false,
}

/** JSON Schema (draft 2020-12) for a project state file. */
export const projectStateSchema: Record<string, unknown> = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://backstage.unseen.co/schema/project-state.json',
  title: 'Backstage project state',
  description:
    'A Backstage project state file, as saved by Studio. Hand-edit static values only (sheetsById.*.staticOverrides); never sequences, keyframes, revisionHistory or definitionVersion. Check edits with `npx backstage validate`.',
  type: 'object',
  required: ['sheetsById', 'revisionHistory', 'definitionVersion'],
  properties: {
    $schema: {type: 'string'},
    sheetsById: {
      type: 'object',
      description: 'Sheet id → sheet state.',
      additionalProperties: sheetStateSchema,
    },
    revisionHistory: {
      type: 'array',
      description:
        'Revision ids this state is based on, newest first. Never hand-edit.',
      items: nonEmptyString,
      minItems: 1,
    },
    definitionVersion: {
      type: 'string',
      description: 'State format version. Never hand-edit.',
    },
  },
  additionalProperties: false,
}
