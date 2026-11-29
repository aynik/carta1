/**
 * Stable ATRAC1 spectral geometry.
 */

const BAND_OFFSETS = new Int32Array([0, 128, 256, 512])

/**
 * Calculate a band's offset in the 512-coefficient spectrum.
 *
 * @param {i32} bandIndex
 * @returns {i32}
 */
export function calculateBandOffset(bandIndex) {
  return BAND_OFFSETS[bandIndex]
}

/**
 * Extract one band from the full coefficient spectrum.
 *
 * @param {Float32Array} coefficients
 * @param {i32} bandIndex
 * @returns {Float32Array}
 */
export function extractBandCoefficients(coefficients, bandIndex) {
  return coefficients.subarray(
    BAND_OFFSETS[bandIndex],
    BAND_OFFSETS[bandIndex + 1]
  )
}
