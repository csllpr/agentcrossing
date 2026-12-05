// WebGL draws below the 62 CSS px shell bar. At DPR 1 and regular render scale,
// the same scene size can be used for frame pacing, GPU queries and captures.
export function profileSize(fullHD = false) {
  const width = fullHD ? 1920 : 1280;
  const height = fullHD ? 1080 : 738;
  return { width, height, viewport: { width, height: height + 62 } };
}
