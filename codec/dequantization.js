/**
 * Carta1 dequantization stage.
 */

import { QUANTIZATION_SIGN_BIT_SHIFT } from './core/constants.js'
import {
  BFU_BAND_BOUNDARIES,
  BFU_START_LONG,
  BFU_START_SHORT,
  SCALE_FACTORS,
  WORD_LENGTH_BITS,
} from './core/tables.js'

/**
 * Reconstruct the continuous ATRAC1 spectrum.
 *
 * @returns {Function}
 */
export function dequantize() {
  /**
   * @param {object} frameData
   * @returns {object}
   */
  return (frameData) => {
    const coefficients = new Float32Array(512)
    const {
      nBfu,
      scaleFactorIndices,
      wordLengthIndices,
      quantizedCoefficients,
      blockModes,
    } = frameData

    for (let bfu = 0; bfu < nBfu; bfu++) {
      const bitsPerSample = WORD_LENGTH_BITS[wordLengthIndices[bfu]]
      if (bitsPerSample === 0) continue

      let band = 0
      if (bfu >= BFU_BAND_BOUNDARIES[0]) band = 1
      if (bfu >= BFU_BAND_BOUNDARIES[1]) band = 2

      const position =
        blockModes[band] === 0 ? BFU_START_LONG[bfu] : BFU_START_SHORT[bfu]
      const quantized = quantizedCoefficients[bfu]
      const scaleFactor = SCALE_FACTORS[scaleFactorIndices[bfu]]
      const quantRange =
        (1 << (bitsPerSample - QUANTIZATION_SIGN_BIT_SHIFT)) - 1
      const invScale = scaleFactor / quantRange

      for (let i = 0; i < quantized.length; i++) {
        coefficients[position + i] = quantized[i] * invScale
      }
    }

    return { coefficients, blockModes }
  }
}
