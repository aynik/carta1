/**
 * Carta1 Audio Codec - Spectrum Quantization
 *
 * This module handles the quantization and dequantization of MDCT frequency coefficients
 * for the Carta1 audio codec. It provides functions to convert floating-point frequency
 * domain data into integer representations suitable for bitstream encoding.
 *
 * The quantization process uses per-BFU scale factors and uniform mid-tread
 * quantization to convert MDCT coefficients into signed bit-packed integers.
 */

import { QUANTIZATION_SIGN_BIT_SHIFT } from '../core/constants.js'
import { SCALE_FACTORS } from '../core/tables.js'

/**
 * Quantize coefficients.
 * @param {Float32Array} coefficients
 * @param {i32} scaleFactorIndex
 * @param {i32} bitsPerSample
 * @returns {Int32Array} out
 */
export function quantize(coefficients, scaleFactorIndex, bitsPerSample) {
  const length = coefficients.length
  const out = new Int32Array(length)
  if (bitsPerSample === 0) {
    return out
  }

  const scaleFactor = SCALE_FACTORS[scaleFactorIndex]
  const quantRange = (1 << (bitsPerSample - QUANTIZATION_SIGN_BIT_SHIFT)) - 1
  const normFactor = quantRange / scaleFactor

  const hi = quantRange
  const lo = -quantRange

  for (let i = 0; i < length; i++) {
    const x = coefficients[i] * normFactor
    if (x >= hi) {
      out[i] = hi
    } else if (x <= lo) {
      out[i] = lo
    } else {
      out[i] = (x + (x >= 0 ? 0.5 : -0.5)) | 0
    }
  }

  return out
}

/**
 * Dequantize coefficients.
 * @param {Int32Array} quantized
 * @param {i32} scaleFactorIndex
 * @param {i32} bitsPerSample
 * @returns {Float32Array}
 */
export function dequantize(quantized, scaleFactorIndex, bitsPerSample) {
  if (bitsPerSample === 0) {
    return new Float32Array(quantized.length)
  }

  const scaleFactor = SCALE_FACTORS[scaleFactorIndex]
  const quantRange = (1 << (bitsPerSample - QUANTIZATION_SIGN_BIT_SHIFT)) - 1

  const deq = new Float32Array(quantized.length)
  for (let i = 0; i < quantized.length; i++) {
    deq[i] = (quantized[i] * scaleFactor) / quantRange
  }
  return deq
}
