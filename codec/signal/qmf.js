/** ATRAC1 two-band polyphase quadrature-mirror analysis and synthesis. */

import {
  QMF_ANALYSIS_TERMS,
  QMF_ANALYSIS_WINDOW_SAMPLES,
  QMF_BANDS,
  QMF_SYNTHESIS_DELAY_ROWS,
  QMF_SYNTHESIS_TERMS,
} from '../core/constants.js'
import { QMF_EVEN, QMF_ODD } from '../core/tables.js'

/**
 * Transform a window of samples into two chronological subband rows.
 * The input includes the preceding 46 samples of history.
 *
 * @param {Float32Array} input
 * @param {Float32Array[]} outputBands
 * @returns {Float32Array[]}
 * @nativeUnchecked Native callers supply frame-bounded buffers and indices.
 */
export function analyzeQmf(input, outputBands) {
  if (
    !(input instanceof Float32Array) ||
    outputBands?.length !== QMF_BANDS ||
    !(outputBands[0] instanceof Float32Array) ||
    !(outputBands[1] instanceof Float32Array) ||
    outputBands[1].length !== outputBands[0].length
  ) {
    throw new RangeError('QMF analysis geometry is invalid')
  }

  const lowBand = outputBands[0]
  const highBand = outputBands[1]
  const sampleCount = lowBand.length
  const requiredSamples =
    Math.max(0, sampleCount - 1) * QMF_BANDS + QMF_ANALYSIS_WINDOW_SAMPLES
  if (input.length < requiredSamples) {
    throw new RangeError('QMF analysis window is incomplete')
  }

  for (let sample = 0; sample < sampleCount; sample++) {
    const offset = sample * 2
    let even = 0
    let odd = 0
    for (let term = 0; term < QMF_ANALYSIS_TERMS; term++) {
      even += input[offset + 47 - term * 2] * QMF_EVEN[term]
      odd += input[offset + 46 - term * 2] * QMF_ODD[term]
    }
    lowBand[sample] = even + odd
    highBand[sample] = even - odd
  }
  return outputBands
}

/**
 * Reconstruct interleaved PCM using a circular polyphase delay line.
 *
 * @param {Float32Array[]} inputBands Chronological subband rows.
 * @param {Float32Array} delay Caller-owned component delay ring.
 * @param {i32} delayRow Current delay-ring row.
 * @param {Float32Array} output Caller-owned interleaved PCM output.
 * @returns {i32} Next delay-ring row.
 * @nativeUnchecked Native callers supply frame-bounded buffers and indices.
 */
export function synthesizeQmf(inputBands, delay, delayRow, output) {
  if (
    inputBands?.length !== QMF_BANDS ||
    !(inputBands[0] instanceof Float32Array) ||
    !(inputBands[1] instanceof Float32Array) ||
    inputBands[1].length !== inputBands[0].length ||
    !(delay instanceof Float32Array) ||
    delay.length !== QMF_SYNTHESIS_DELAY_ROWS * QMF_BANDS ||
    !Number.isInteger(delayRow) ||
    delayRow < 0 ||
    delayRow >= QMF_SYNTHESIS_DELAY_ROWS ||
    !(output instanceof Float32Array) ||
    output.length < inputBands[0].length * QMF_BANDS
  ) {
    throw new RangeError('QMF synthesis geometry is invalid')
  }

  const lowBand = inputBands[0]
  const highBand = inputBands[1]
  const sampleCount = lowBand.length

  for (let sample = 0; sample < sampleCount; sample++) {
    const low = lowBand[sample]
    const high = highBand[sample]
    delay[delayRow * 2] = low + high
    delay[delayRow * 2 + 1] = low - high

    let even = 0
    let odd = 0
    let row = delayRow - 1
    if (row < 0) row = QMF_SYNTHESIS_DELAY_ROWS - 1
    let term = 0
    for (let r = row; r >= 0; r--) {
      even += delay[r * 2 + 1] * QMF_ODD[term]
      odd += delay[r * 2] * QMF_EVEN[term]
      term++
    }
    for (
      let r = QMF_SYNTHESIS_DELAY_ROWS - 1;
      term < QMF_SYNTHESIS_TERMS;
      r--
    ) {
      even += delay[r * 2 + 1] * QMF_ODD[term]
      odd += delay[r * 2] * QMF_EVEN[term]
      term++
    }
    output[sample * 2] = even
    output[sample * 2 + 1] = odd
    delayRow = row
  }
  return delayRow
}
