/** ATRAC1 spectral ordering. */

/**
 * Reverse spectral order for ATRAC1 mid and high bands.
 *
 * @param {Float32Array} spectrum Spectrum in transform order.
 * @param {object} reversalBuffers Reusable outputs indexed by spectrum length.
 * @returns {Float32Array} Reversed spectrum.
 * @nativeUnchecked Native callers supply frame-bounded spectrum and reversal buffers.
 */
export function reverseSpectrum(spectrum, reversalBuffers) {
  const count = spectrum.length
  /** @type {Float32Array} */
  const reversed = reversalBuffers[count]
  for (let index = 0; index < count; index++) {
    reversed[index] = spectrum[count - 1 - index]
  }
  return reversed
}
