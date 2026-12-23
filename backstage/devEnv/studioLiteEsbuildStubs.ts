import path from 'path'
import type * as esbuild from 'esbuild'

// Plain modules Lite may import. CurveEditorPopover/shared holds the easing
// presets the AI action layer reads (data only, no imports).
const SEQUENCE_EDITOR_PANEL_ALLOW =
  /sequenceEditLimits|whatPropIsHighlighted|graphEditorColors|sequenceEditorObjectNamespaces|CurveEditorPopover\/shared$/

export function createStudioLiteEsbuildStubsPlugin(
  studioSrcDir: string,
): esbuild.Plugin {
  const stubDir = path.join(studioSrcDir, 'studio-lite-build')
  const emptyPanelStub = path.join(stubDir, 'emptyReactComponent.liteStub.tsx')

  return {
    name: 'backstage-studio-lite-stubs',
    setup(build) {
      build.onResolve({filter: /sequencePlayback$/}, () => ({
        path: path.join(stubDir, 'sequencePlayback.liteStub.ts'),
      }))

      build.onResolve({filter: /panels\/SequenceEditorPanel\//}, (args) => {
        if (SEQUENCE_EDITOR_PANEL_ALLOW.test(args.path)) {
          return undefined
        }
        if (/sequencePlayback$/.test(args.path)) {
          return undefined
        }
        return {path: emptyPanelStub}
      })

      build.onResolve({filter: /getNearbyKeyframesOfTrack$/}, () => ({
        path: path.join(stubDir, 'getNearbyKeyframesOfTrack.liteStub.tsx'),
      }))

      build.onResolve({filter: /NextPrevKeyframeCursors$/}, () => ({
        path: path.join(stubDir, 'NextPrevKeyframeCursors.liteStub.tsx'),
      }))

      build.onResolve({filter: /GsapClipSequenceIndicator$/}, () => ({
        path: path.join(stubDir, 'GsapClipSequenceIndicator.liteStub.tsx'),
      }))

      build.onResolve({filter: /gsapOutlineMenuItems$/}, () => ({
        path: path.join(stubDir, 'gsapOutlineMenuItems.liteStub.ts'),
      }))

      // Animation clips need a sequence.
      build.onResolve(
        {filter: /sequenceClips\/(AddClipDialog|ClipsSection|ClipUsesTag)$/},
        () => ({path: emptyPanelStub}),
      )

      build.onResolve({filter: /sequenceClips\/addClipRequest$/}, () => ({
        path: path.join(stubDir, 'addClipRequest.liteStub.ts'),
      }))

      build.onResolve({filter: /sequenceClips\/drivenPropMenuItems$/}, () => ({
        path: path.join(stubDir, 'drivenPropMenuItems.liteStub.ts'),
      }))

      build.onResolve({filter: /sequenceClips\/openClip$/}, () => ({
        path: path.join(stubDir, 'openClip.liteStub.ts'),
      }))

      build.onResolve({filter: /GsapReadOnlyDetailsPanel$/}, () => ({
        path: path.join(stubDir, 'GsapReadOnlyDetailsPanel.liteStub.tsx'),
      }))
    },
  }
}
