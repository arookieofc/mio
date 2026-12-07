import type { PluginVideoCodec } from './plugin-video-format'

/** Limits for an app theme's background video. Why video, not animated images: an animated WebP
 *  is decoded in software every frame and cost two to four times the CPU of the same loop as
 *  video. Why these codecs: Chromium can decode them everywhere, in software if need be; HEVC has
 *  no software decoder, so it fails on machines without one in hardware. */
export const PLUGIN_THEME_VIDEO_RULE = {
  codecs: ['h264', 'vp9', 'av1'] satisfies readonly PluginVideoCodec[],
  // Why: a 30-second 960×540 loop is 1.5 to 2.6 MB; the cap leaves room for longer or sharper loops.
  maxBytes: 8 * 1024 * 1024,
  maxDurationMs: 60_000,
  minWidth: 640,
  minHeight: 360,
  // Why: bounds each frame's decode and upload; it is stretched to cover the window anyway.
  maxPixels: 1920 * 1200
} as const

export const PLUGIN_THEME_VIDEO_RULE_TEXT = `H.264 MP4 (recommended: decoded in hardware everywhere) or VP9 or AV1 WebM; at least ${PLUGIN_THEME_VIDEO_RULE.minWidth}×${PLUGIN_THEME_VIDEO_RULE.minHeight}, at most ${PLUGIN_THEME_VIDEO_RULE.maxPixels.toLocaleString('en-US')} pixels, ${PLUGIN_THEME_VIDEO_RULE.maxDurationMs / 1000} seconds and ${PLUGIN_THEME_VIDEO_RULE.maxBytes / 1024 / 1024} MB. No audio track.`
