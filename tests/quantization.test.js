import { describe, it, expect } from 'vitest'
import { groupIntoBFUs } from '../codec/allocation/source'
import { SCALE_FACTORS } from '../codec/core/tables'
import { findScaleFactor } from '../codec/allocation/solve'
import { dequantize, quantize } from '../codec/quantization/spectrum'

describe('Quantization', () => {
  describe('quantize and dequantize', () => {
    it('should perform a round-trip with acceptable error', () => {
      // Use coefficients within the scale factor range (max 1.0)
      const coeffs = new Float32Array([0.123, -0.456, 0.789, -0.95])
      const sfIndex = findScaleFactor(coeffs, coeffs.length)
      const bits = 8

      const quantized = quantize(coeffs, sfIndex, bits)
      const dequantized = dequantize(quantized, sfIndex, bits)

      // Calculate expected quantization error
      const scaleFactor = SCALE_FACTORS[sfIndex]
      const quantRange = (1 << (bits - 1)) - 1
      const quantizationStep = scaleFactor / quantRange

      for (let i = 0; i < coeffs.length; i++) {
        const error = Math.abs(dequantized[i] - coeffs[i])
        // Error should be less than one quantization step
        expect(error).toBeLessThan(quantizationStep)
      }
    })

    it('dequantizes a nonzero word length at scale-factor index zero', () => {
      // Index 0 is 2^-21, not a silence marker; zero word length means silence.
      const values = new Int32Array([-2, -1, 0, 1])
      expect(Array.from(dequantize(values, 0, 2))).toEqual([
        -(2 ** -20),
        -(2 ** -21),
        0,
        2 ** -21,
      ])
      expect(Array.from(dequantize(values, 0, 0))).toEqual([0, 0, 0, 0])
    })

    it('quantizes representable values at scale-factor index zero', () => {
      const scale = SCALE_FACTORS[0]
      const coefficients = new Float32Array([-scale, 0, scale])
      expect(Array.from(quantize(coefficients, 0, 2))).toEqual([-1, 0, 1])
      expect(Array.from(quantize(coefficients, 0, 0))).toEqual([0, 0, 0])
    })

    it('should handle zero input', () => {
      const coeffs = new Float32Array(4).fill(0)
      const quantized = quantize(coeffs, 10, 8)
      expect(quantized.every((v) => v === 0)).toBe(true)
    })

    it('should clip values outside the quantization range', () => {
      const bits = 4
      const quantRange = (1 << (bits - 1)) - 1
      const coeffs = new Float32Array([100, -100]) // Values that will exceed the range
      const sfIndex = 10

      const quantized = quantize(coeffs, sfIndex, bits)
      expect(quantized[0]).toBe(quantRange)
      expect(quantized[1]).toBe(-quantRange)
    })

    it('clamps extreme out-of-range amplitudes without int32 wraparound', () => {
      const bits = 16
      const quantRange = (1 << (bits - 1)) - 1
      const quantized = quantize(new Float32Array([1e6, -1e6]), 0, bits)
      expect(quantized[0]).toBe(quantRange)
      expect(quantized[1]).toBe(-quantRange)
    })
  })

  describe('groupIntoBFUs', () => {
    it('should correctly map coefficients in long block mode', () => {
      const coeffs = new Float32Array(512)
      for (let i = 0; i < 512; i++) coeffs[i] = i
      const blockModes = [0, 0, 0] // All long

      const { bfuData } = groupIntoBFUs(coeffs, blockModes)

      let totalSum = 0
      bfuData.forEach((bfu) => (totalSum += bfu.reduce((s, v) => s + v, 0)))
      const originalSum = coeffs.reduce((s, v) => s + v, 0)

      expect(totalSum).toBeCloseTo(originalSum)
      expect(bfuData[0][0]).toBe(0)
      expect(bfuData[1][0]).toBe(8)
    })

    it('should handle different block modes', () => {
      const coeffs = new Float32Array(512)
      for (let i = 0; i < 512; i++) coeffs[i] = i
      const blockModes = [1, 0, 1] // Mixed modes

      const { bfuData } = groupIntoBFUs(coeffs, blockModes)

      let totalSum = 0
      bfuData.forEach((bfu) => (totalSum += bfu.reduce((s, v) => s + v, 0)))
      const originalSum = coeffs.reduce((s, v) => s + v, 0)

      expect(totalSum).toBeCloseTo(originalSum)
    })
  })
})
